mod auth;
mod dispatch;
#[cfg(test)]
mod tests;

use auth::{Auth, IssuedToken, PendingApproval, TokenStatus};
use axum::{
    http::{HeaderValue, Method},
    Router,
};
use axum_server::{tls_rustls::RustlsConfig, Handle};
use dispatch::{HttpState, RouteRequest, RouteResponse};
use serde::{Deserialize, Serialize};
use std::{
    collections::{HashMap, HashSet},
    io::ErrorKind,
    net::{Ipv4Addr, SocketAddr, TcpListener},
    path::PathBuf,
    sync::{Arc, Mutex, MutexGuard},
    time::Duration,
};
use tauri::{ipc::Channel, AppHandle, Manager, State, Webview};
use tokio::sync::{oneshot, watch, Semaphore};
use uuid::Uuid;

use crate::resource::{self, ResourceSessions};

#[derive(Default)]
pub struct HttpServers(Mutex<HashMap<u16, Server>>);

struct Server {
    session_id: String,
    webview: String,
    state: Arc<HttpState>,
    handle: Handle<SocketAddr>,
    done: watch::Receiver<bool>,
    stopping: bool,
}

impl Server {
    fn stop(&mut self) {
        if !self.stopping {
            self.stopping = true;
            self.handle.graceful_shutdown(Some(Duration::from_secs(3)));
        }
    }
}

impl HttpServers {
    fn lock(&self) -> Result<MutexGuard<'_, HashMap<u16, Server>>, String> {
        self.0
            .lock()
            .map_err(|_| "HTTP server registry is unavailable.".into())
    }

    pub(crate) async fn stop_session(&self, id: &str) -> Result<(), String> {
        let waiters: Vec<_> = self
            .lock()?
            .values_mut()
            .filter(|server| server.session_id == id)
            .map(|server| {
                server.stop();
                server.done.clone()
            })
            .collect();
        for mut done in waiters {
            let _ = done.wait_for(|finished| *finished).await;
        }
        Ok(())
    }

    pub(crate) fn stop_webview(&self, label: &str) {
        if let Ok(mut servers) = self.lock() {
            for server in servers
                .values_mut()
                .filter(|server| server.webview == label)
            {
                server.stop();
            }
        }
    }

    fn owned_state(&self, target: &Target, webview: &Webview) -> Result<Arc<HttpState>, String> {
        self.lock()?
            .get(&target.port)
            .filter(|server| owns(server, target, webview) && !server.stopping)
            .map(|server| server.state.clone())
            .ok_or_else(|| "The HTTP server is not running in this session.".into())
    }
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Target {
    session_id: String,
    port: u16,
}

fn owns(server: &Server, target: &Target, webview: &Webview) -> bool {
    server.session_id == target.session_id && server.webview == webview.label()
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Options {
    host_label: Option<String>,
    #[serde(default)]
    routes: Vec<Route>,
    #[serde(rename = "static")]
    static_files: Option<StaticFiles>,
    cors: Option<Cors>,
    auth: Option<Access>,
    dev_proxy_origin: Option<String>,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Route {
    method: String,
    path: String,
    handler: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct StaticFiles {
    resource_id: String,
    path: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct Cors {
    allowed_origins: Vec<String>,
}

#[derive(Clone, Copy, Deserialize, PartialEq)]
#[serde(rename_all = "lowercase")]
enum Access {
    Required,
    None,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ServerStatus {
    state: &'static str,
    base_url: Option<String>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StartedServer {
    base_url: String,
}

fn valid_host_label(label: &str) -> bool {
    let valid_end = |value: &u8| value.is_ascii_lowercase() || value.is_ascii_digit();
    (1..=63).contains(&label.len())
        && label.as_bytes().first().is_some_and(valid_end)
        && label.as_bytes().last().is_some_and(valid_end)
        && label.bytes().all(|byte| valid_end(&byte) || byte == b'-')
        && !label.starts_with("xn--")
}

fn route_pattern(path: &str) -> Result<String, String> {
    if path == "/" {
        return Ok(path.into());
    }
    let invalid = || format!("Invalid HTTP route path '{path}'.");
    let mut pattern = String::new();
    let mut parameters = HashSet::new();
    for part in path.strip_prefix('/').ok_or_else(invalid)?.split('/') {
        pattern.push('/');
        if let Some(parameter) = part.strip_prefix(':') {
            if parameter.is_empty()
                || !parameter
                    .bytes()
                    .all(|byte| byte.is_ascii_alphanumeric() || byte == b'_')
                || !parameters.insert(parameter)
            {
                return Err(invalid());
            }
            pattern.push('{');
            pattern.push_str(parameter);
            pattern.push('}');
        } else if part.is_empty()
            || part == "."
            || part == ".."
            || !part
                .bytes()
                .all(|byte| byte.is_ascii_alphanumeric() || b"-._~".contains(&byte))
        {
            return Err(invalid());
        } else {
            pattern.push_str(part);
        }
    }
    if pattern == "/_mebaco" || pattern.starts_with("/_mebaco/") {
        return Err("The /_mebaco path is reserved for server authentication.".into());
    }
    Ok(pattern)
}

fn prepare_routes(routes: Vec<Route>) -> Result<dispatch::Routes, String> {
    let mut paths: HashMap<String, HashMap<Method, String>> = HashMap::new();
    for route in routes {
        if route.method.is_empty()
            || !route.method.bytes().all(|byte| byte.is_ascii_uppercase())
            || matches!(route.method.as_str(), "CONNECT" | "TRACE")
            || route.handler.is_empty()
        {
            return Err("A route requires an uppercase HTTP method and a Function ID.".into());
        }
        let method =
            Method::from_bytes(route.method.as_bytes()).map_err(|error| error.to_string())?;
        if paths
            .entry(route_pattern(&route.path)?)
            .or_default()
            .insert(method, route.handler)
            .is_some()
        {
            return Err(format!("Duplicate route {} {}.", route.method, route.path));
        }
    }
    let mut router = matchit::Router::new();
    for (path, methods) in paths {
        router
            .insert(&path, methods)
            .map_err(|error| format!("Invalid route '{path}': {error}"))?;
    }
    Ok(router)
}

fn prepare_origins(cors: Option<Cors>) -> Result<HashSet<HeaderValue>, String> {
    cors.into_iter()
        .flat_map(|cors| cors.allowed_origins)
        .map(|value| {
            let parsed =
                url::Url::parse(&value).map_err(|_| format!("Invalid CORS origin '{value}'."))?;
            if !matches!(parsed.scheme(), "http" | "https")
                || parsed.origin().ascii_serialization() != value
            {
                return Err(format!(
                    "Expected a complete HTTP or HTTPS origin: '{value}'."
                ));
            }
            HeaderValue::from_str(&value).map_err(|error| error.to_string())
        })
        .collect()
}

async fn load_tls(directory: PathBuf, hostname: &str) -> Result<RustlsConfig, String> {
    let directory = directory.join("http-server-tls").join(hostname);
    let pem = tokio::fs::read(directory.join("cert.pem"))
        .await
        .map_err(|error| format!("TLS certificate for {hostname} is unavailable: {error}"))?;
    let cert = rustls_pemfile::certs(&mut pem.as_slice())
        .next()
        .transpose()
        .map_err(|error| error.to_string())?
        .ok_or("A PEM certificate is required.")?;
    let cert = webpki::EndEntityCert::try_from(&cert).map_err(|error| error.to_string())?;
    let name = hostname.try_into().map_err(|_| "Invalid TLS hostname.")?;
    cert.verify_is_valid_for_subject_name(&name)
        .map_err(|error| format!("The TLS certificate does not match {hostname}: {error}"))?;
    let key = tokio::fs::read(directory.join("key.pem"))
        .await
        .map_err(|error| format!("TLS private key for {hostname} is unavailable: {error}"))?;
    RustlsConfig::from_pem(pem, key)
        .await
        .map_err(|error| format!("Invalid TLS configuration for {hostname}: {error}"))
}

#[tauri::command]
pub async fn http_server_start(
    target: Target,
    options: Options,
    channel: Channel<RouteRequest>,
    app: AppHandle,
    webview: Webview,
    servers: State<'_, HttpServers>,
    resources: State<'_, ResourceSessions>,
) -> Result<StartedServer, String> {
    if target.port == 0 || (options.routes.is_empty() && options.static_files.is_none()) {
        return Err(
            "A fixed port and at least one route or a static directory are required.".into(),
        );
    }
    let protected = options.auth.unwrap_or(if options.routes.is_empty() {
        Access::None
    } else {
        Access::Required
    }) == Access::Required;
    let host = match &options.host_label {
        Some(label) if valid_host_label(label) => format!("{label}.localhost"),
        Some(_) => return Err("hostLabel must be a single DNS label of 1–63 lowercase ASCII letters, digits or hyphens, starting and ending with a letter or digit. IDN labels are unsupported.".into()),
        None => "127.0.0.1".into(),
    };
    let tls = if options.host_label.is_some() {
        Some(
            load_tls(
                app.path()
                    .app_config_dir()
                    .map_err(|error| error.to_string())?,
                &host,
            )
            .await?,
        )
    } else {
        None
    };
    let authority = format!("{host}:{}", target.port);
    let scheme = if tls.is_some() { "https" } else { "http" };
    let base_url = format!("{scheme}://{authority}/");
    let origin = url::Url::parse(&base_url)
        .map_err(|error| error.to_string())?
        .origin()
        .ascii_serialization();
    let browser_auth = protected && options.static_files.is_some();
    if browser_auth && tls.is_none() {
        return Err("Protected static files require HTTPS. Specify hostLabel and configure a certificate for it.".into());
    }
    let static_root = options
        .static_files
        .map(|files| {
            resource::http_static_root(
                &resources,
                &target.session_id,
                &files.resource_id,
                &files.path,
            )
        })
        .transpose()?;
    let routes = prepare_routes(options.routes)?;
    let cors = prepare_origins(options.cors)?;
    let dev_proxy_origin = options.dev_proxy_origin.map(|origin| {
        let parsed = url::Url::parse(&origin).map_err(|_| "Invalid devProxyOrigin.")?;
        if !browser_auth || parsed.scheme() != "https" || parsed.host_str() != Some(host.as_str())
            || parsed.origin().ascii_serialization() != origin || parsed.port() == Some(target.port) {
            return Err("devProxyOrigin must be an HTTPS origin using the same hostLabel and a different port.");
        }
        Ok(origin)
    }).transpose()?;
    let state = Arc::new(HttpState {
        base_url: base_url.clone(),
        origin,
        authority,
        default_authority: ((scheme == "https" && target.port == 443)
            || (scheme == "http" && target.port == 80))
            .then_some(host),
        dev_proxy_origin,
        browser_auth,
        protected,
        static_root,
        routes,
        cors,
        channel,
        cookie: format!("__Host-mebaco-session-{}", target.port),
        auth: Mutex::new(Auth::default()),
        pending: Mutex::new(HashMap::new()),
        concurrency: Semaphore::new(32),
    });
    let router = Router::new()
        .fallback(dispatch::handle)
        .with_state(state.clone());
    let handle = Handle::new();
    let handle_for_task = handle.clone();
    let (done, done_receiver) = watch::channel(false);
    let (launched, ready) = oneshot::channel();
    let address = SocketAddr::from((Ipv4Addr::LOCALHOST, target.port));
    {
        let mut registry = servers.lock()?;
        if !resource::session_exists(&resources, &target.session_id)? {
            return Err("The owning runtime session is closed.".into());
        }
        if registry.contains_key(&target.port) {
            return Err(format!("PORT_IN_USE: {address}"));
        }
        let listener = TcpListener::bind(address).map_err(|error| match error.kind() {
            ErrorKind::AddrInUse => format!("PORT_IN_USE: {address}"),
            _ => format!("Could not bind {address}: {error}"),
        })?;
        listener
            .set_nonblocking(true)
            .map_err(|error| error.to_string())?;
        let port = target.port;
        let app = app.clone();
        let make_service = router.into_make_service();
        let serve = if let Some(tls) = tls {
            let server =
                axum_server::from_tcp_rustls(listener, tls).map_err(|error| error.to_string())?;
            tauri::async_runtime::spawn(server.handle(handle_for_task).serve(make_service))
        } else {
            let server = axum_server::from_tcp(listener).map_err(|error| error.to_string())?;
            tauri::async_runtime::spawn(server.handle(handle_for_task).serve(make_service))
        };
        registry.insert(
            port,
            Server {
                session_id: target.session_id,
                webview: webview.label().into(),
                state,
                handle: handle.clone(),
                done: done_receiver,
                stopping: false,
            },
        );
        let ready_handle = handle.clone();
        tauri::async_runtime::spawn(async move {
            let _ = launched.send(ready_handle.listening().await);
        });
        tauri::async_runtime::spawn(async move {
            let outcome = serve.await;
            if let Ok(mut registry) = app.state::<HttpServers>().lock() {
                registry.remove(&port);
            }
            let _ = done.send(true);
            match outcome {
                Ok(Err(error)) => log::error!("HTTP server on port {port} failed: {error}"),
                Err(error) => log::error!("HTTP server on port {port} ended unexpectedly: {error}"),
                Ok(Ok(())) => {}
            }
        });
    }
    ready
        .await
        .ok()
        .flatten()
        .ok_or("The HTTP server did not start listening.")?;
    Ok(StartedServer { base_url })
}

#[tauri::command]
pub async fn http_server_stop(
    target: Target,
    webview: Webview,
    servers: State<'_, HttpServers>,
) -> Result<(), String> {
    let mut done = {
        let mut registry = servers.lock()?;
        let Some(server) = registry
            .get_mut(&target.port)
            .filter(|server| owns(server, &target, &webview))
        else {
            return Ok(());
        };
        server.stop();
        server.done.clone()
    };
    let _ = done.wait_for(|finished| *finished).await;
    Ok(())
}

#[tauri::command]
pub fn http_server_status(
    target: Target,
    webview: Webview,
    servers: State<'_, HttpServers>,
) -> Result<ServerStatus, String> {
    Ok(servers
        .lock()?
        .get(&target.port)
        .filter(|server| owns(server, &target, &webview))
        .map_or(
            ServerStatus {
                state: "stopped",
                base_url: None,
            },
            |server| ServerStatus {
                state: if server.stopping {
                    "stopping"
                } else {
                    "listening"
                },
                base_url: Some(server.state.base_url.clone()),
            },
        ))
}

#[tauri::command]
pub fn http_server_respond(
    target: Target,
    request_id: Uuid,
    response: Option<RouteResponse>,
    webview: Webview,
    servers: State<'_, HttpServers>,
) -> Result<(), String> {
    let state = servers
        .lock()?
        .get(&target.port)
        .filter(|server| owns(server, &target, &webview))
        .map(|server| server.state.clone());
    if let Some(state) = state {
        if let Some(sender) = state
            .pending
            .lock()
            .map_err(|_| "HTTP request registry unavailable.")?
            .remove(&request_id)
        {
            let _ = sender.send(response);
        }
    }
    Ok(())
}

#[tauri::command]
pub fn http_server_issue_token(
    target: Target,
    expires_in_seconds: Option<u32>,
    webview: Webview,
    servers: State<'_, HttpServers>,
) -> Result<IssuedToken, String> {
    servers
        .owned_state(&target, &webview)?
        .auth
        .lock()
        .map_err(|_| "HTTP authentication unavailable.")?
        .issue(expires_in_seconds.unwrap_or(900))
}

#[tauri::command]
pub fn http_server_revoke_token(
    target: Target,
    token_id: Uuid,
    webview: Webview,
    servers: State<'_, HttpServers>,
) -> Result<(), String> {
    servers
        .owned_state(&target, &webview)?
        .auth
        .lock()
        .map_err(|_| "HTTP authentication unavailable.")?
        .revoke(token_id)
}

#[tauri::command]
pub fn http_server_token_status(
    target: Target,
    token_id: Uuid,
    webview: Webview,
    servers: State<'_, HttpServers>,
) -> Result<TokenStatus, String> {
    let state = servers.owned_state(&target, &webview)?;
    let status = state
        .auth
        .lock()
        .map_err(|_| "HTTP authentication unavailable.")?
        .token_status(token_id);
    Ok(status)
}

#[tauri::command]
pub fn http_server_pending_approvals(
    target: Target,
    webview: Webview,
    servers: State<'_, HttpServers>,
) -> Result<Vec<PendingApproval>, String> {
    let state = servers.owned_state(&target, &webview)?;
    let approvals = state
        .auth
        .lock()
        .map_err(|_| "HTTP authentication unavailable.")?
        .pending();
    Ok(approvals)
}

#[tauri::command]
pub fn http_server_approve(
    target: Target,
    request_id: Uuid,
    webview: Webview,
    servers: State<'_, HttpServers>,
) -> Result<(), String> {
    servers
        .owned_state(&target, &webview)?
        .auth
        .lock()
        .map_err(|_| "HTTP authentication unavailable.")?
        .approve(request_id)
}
