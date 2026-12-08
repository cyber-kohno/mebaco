use super::*;
use axum::{
    body::Body,
    extract::{Request, State as AxumState},
    http::{header, StatusCode},
};
use serde_json::{json, Value};
use tauri::ipc::InvokeResponseBody;

#[test]
fn validates_host_labels_and_route_patterns() {
    for label in ["t", "2", "inventory-v2", &"a".repeat(63)] {
        assert!(valid_host_label(label));
    }
    for label in [
        "",
        "Tools",
        "tools.localhost",
        "inventory/report",
        "-tools",
        "tools-",
        "ツール",
        "xn--bcher-kva",
        &"a".repeat(64),
    ] {
        assert!(!valid_host_label(label));
    }
    assert_eq!(route_pattern("/items/:id").unwrap(), "/items/{id}");
    assert!(route_pattern("/items/:id/:id").is_err());
    assert_eq!(local_host(None).unwrap(), "127.0.0.1");
    assert_eq!(local_host(Some("tools")).unwrap(), "tools.localhost");
    assert!(local_host(Some("tools.localhost")).is_err());
}

fn state(channel: Channel<RouteRequest>) -> Arc<HttpState> {
    Arc::new(HttpState {
        base_url: "http://tools.localhost:4310/".into(),
        authority: "tools.localhost:4310".into(),
        default_authority: None,
        protected: true,
        static_root: None,
        routes: prepare_routes(vec![Route {
            method: "GET".into(),
            path: "/items/:id".into(),
            handler: "findItem".into(),
        }])
        .unwrap(),
        cors: prepare_origins(Some(Cors {
            allowed_origins: vec!["http://127.0.0.1:5173".into()],
        }))
        .unwrap(),
        channel,
        auth: Mutex::new(Auth::default()),
        pending: Mutex::new(HashMap::new()),
        concurrency: Semaphore::new(1),
    })
}

fn request(method: Method, path: &str) -> axum::http::request::Builder {
    Request::builder()
        .method(method)
        .uri(path)
        .header(header::HOST, "tools.localhost:4310")
}

#[test]
fn authentication_requires_an_explicit_option_even_with_routes() {
    let mut options = json!({
        "routes": [{ "method": "GET", "path": "/items", "handler": "0" }],
        "staticSource": { "resourceId": "workspace", "path": "." },
    });
    let parsed: Options = serde_json::from_value(options.clone()).unwrap();
    assert!(!parsed.requires_auth());

    options["auth"] = json!("none");
    let parsed: Options = serde_json::from_value(options.clone()).unwrap();
    assert!(!parsed.requires_auth());

    options["auth"] = json!("required");
    let parsed: Options = serde_json::from_value(options).unwrap();
    assert!(parsed.requires_auth());
}

#[test]
fn accepts_static_source_and_rejects_the_old_property_name() {
    let source = json!({ "resourceId": "workspace", "path": "dist" });
    let parsed: Options = serde_json::from_value(json!({ "staticSource": source.clone() })).unwrap();
    let parsed_source = parsed.static_source.unwrap();
    assert_eq!(parsed_source.resource_id.as_deref(), Some("workspace"));
    assert_eq!(parsed_source.path, "dist");
    assert!(serde_json::from_value::<Options>(json!({ "static": source })).is_err());
}

#[test]
fn validates_cors_and_dispatches_only_with_a_valid_token() {
    assert_cors_and_dispatch("http://127.0.0.1:5173", "http://127.0.0.1:5173");
}

#[test]
fn wildcard_cors_accepts_an_unlisted_origin() {
    assert_cors_and_dispatch("*", "http://tauri.localhost");
}

fn assert_cors_and_dispatch(allowed_origin: &str, origin: &str) {
    tauri::async_runtime::block_on(async {
        let (tx, mut rx) = tokio::sync::mpsc::unbounded_channel();
        let mut state = state(Channel::new(move |message| {
            if let InvokeResponseBody::Json(value) = message {
                let _ = tx.send(serde_json::from_str::<Value>(&value).unwrap());
            }
            Ok(())
        }));
        Arc::get_mut(&mut state).unwrap().cors = prepare_origins(Some(Cors {
            allowed_origins: vec![allowed_origin.into()],
        }))
        .unwrap();
        let call = |request| dispatch::handle(AxumState(state.clone()), request);
        let path = "/items/A001?tag=pen&tag=paper";
        let preflight = call(
            request(Method::OPTIONS, path)
                .header(header::ORIGIN, origin)
                .header(header::ACCESS_CONTROL_REQUEST_METHOD, "GET")
                .header(header::ACCESS_CONTROL_REQUEST_HEADERS, "authorization")
                .body(Body::empty())
                .unwrap(),
        )
        .await;
        assert_eq!(preflight.status(), StatusCode::NO_CONTENT);
        assert_eq!(
            preflight.headers()[header::ACCESS_CONTROL_ALLOW_ORIGIN],
            allowed_origin
        );
        let unauthorized = call(request(Method::GET, path).body(Body::empty()).unwrap()).await;
        assert_eq!(unauthorized.status(), StatusCode::UNAUTHORIZED);
        assert!(rx.try_recv().is_err());

        let issued = serde_json::to_value(state.auth.lock().unwrap().issue(900).unwrap()).unwrap();
        let token = issued["token"].as_str().unwrap();
        let token_id = Uuid::parse_str(issued["tokenId"].as_str().unwrap()).unwrap();
        let build = || {
            request(Method::GET, path)
                .header(header::ORIGIN, origin)
                .header(header::AUTHORIZATION, format!("Bearer {token}"))
                .body(Body::empty())
                .unwrap()
        };
        let response = tauri::async_runtime::spawn(call(build()));
        let message = tokio::time::timeout(Duration::from_secs(1), rx.recv())
            .await
            .unwrap()
            .unwrap();
        assert_eq!(message["handler"], "findItem");
        assert_eq!(message["request"]["params"]["id"], "A001");
        assert_eq!(message["request"]["query"]["tag"], json!(["pen", "paper"]));
        assert!(message["request"]["headers"].get("authorization").is_none());
        let request_id = Uuid::parse_str(message["requestId"].as_str().unwrap()).unwrap();
        state
            .pending
            .lock()
            .unwrap()
            .remove(&request_id)
            .unwrap()
            .send(Some(
                serde_json::from_value(json!({ "status": 200, "body": { "id": "A001" } })).unwrap(),
            ))
            .ok()
            .unwrap();
        let response = response.await.unwrap();
        assert_eq!(response.status(), StatusCode::OK);
        assert_eq!(
            response.headers()[header::ACCESS_CONTROL_ALLOW_ORIGIN],
            allowed_origin
        );
        assert_eq!(
            serde_json::to_value(state.auth.lock().unwrap().token_status(token_id)).unwrap()
                ["state"],
            "active"
        );
        state.auth.lock().unwrap().revoke(token_id).unwrap();
        assert_eq!(call(build()).await.status(), StatusCode::UNAUTHORIZED);
    });
}

#[test]
fn protected_static_files_require_a_bearer_token() {
    tauri::async_runtime::block_on(async {
        let mut state = state(Channel::new(|_| Ok(())));
        Arc::get_mut(&mut state).unwrap().static_root =
            Some(std::fs::canonicalize(env!("CARGO_MANIFEST_DIR")).unwrap());
        let call = |request| dispatch::handle(AxumState(state.clone()), request);
        let build = || request(Method::GET, "/Cargo.toml");
        let anonymous = call(build().body(Body::empty()).unwrap()).await;
        assert_eq!(anonymous.status(), StatusCode::UNAUTHORIZED);
        assert_eq!(anonymous.headers()[header::WWW_AUTHENTICATE], "Bearer");
        let issued = serde_json::to_value(state.auth.lock().unwrap().issue(900).unwrap()).unwrap();
        let token = issued["token"].as_str().unwrap();
        let authorized = call(
            build()
                .header(header::AUTHORIZATION, format!("Bearer {token}"))
                .body(Body::empty())
                .unwrap(),
        )
        .await;
        assert_eq!(authorized.status(), StatusCode::OK);
    });
}

#[test]
fn serves_multiple_directories_on_one_loopback_port_and_releases_the_listener() {
    use tokio::io::{AsyncReadExt, AsyncWriteExt};

    tauri::async_runtime::block_on(async {
        let root = std::env::temp_dir().join(format!("mebaco-http-test-{}", Uuid::new_v4()));
        for (directory, html) in [("inventory", "Inventory"), ("report", "Report")] {
            std::fs::create_dir_all(root.join(directory)).unwrap();
            std::fs::write(root.join(directory).join("index.html"), html).unwrap();
        }
        let listener = TcpListener::bind((Ipv4Addr::LOCALHOST, 0)).unwrap();
        let address = listener.local_addr().unwrap();
        let authority = format!("{}:{}", local_host(Some("tools")).unwrap(), address.port());
        let mut state = Arc::into_inner(state(Channel::new(|_| Ok(())))).unwrap();
        state.protected = false;
        state.authority = authority.clone();
        state.static_root = Some(std::fs::canonicalize(&root).unwrap());
        let handle = Handle::new();
        let router = Router::new()
            .fallback(dispatch::handle)
            .with_state(Arc::new(state));
        let server = axum_server::from_tcp(listener)
            .unwrap()
            .handle(handle.clone());
        let task = tauri::async_runtime::spawn(server.serve(router.into_make_service()));
        assert_eq!(handle.listening().await, Some(address));
        let call = |path: &'static str, authority: String| async move {
            let mut socket = tokio::net::TcpStream::connect(address).await.unwrap();
            let request =
                format!("GET {path} HTTP/1.1\r\nHost: {authority}\r\nConnection: close\r\n\r\n");
            socket.write_all(request.as_bytes()).await.unwrap();
            let mut body = String::new();
            tokio::time::timeout(Duration::from_secs(2), socket.read_to_string(&mut body))
                .await
                .unwrap()
                .unwrap();
            body
        };
        let inventory_redirect = call("/inventory", authority.clone()).await;
        let inventory = call("/inventory/", authority.clone()).await;
        let report = call("/report/", authority).await;
        let unexpected_host = call("/inventory/", address.to_string()).await;
        handle.graceful_shutdown(Some(Duration::from_secs(1)));
        task.await.unwrap().unwrap();
        for directory in ["inventory", "report"] {
            std::fs::remove_file(root.join(directory).join("index.html")).unwrap();
            std::fs::remove_dir(root.join(directory)).unwrap();
        }
        std::fs::remove_dir(root).unwrap();

        assert!(inventory_redirect.starts_with("HTTP/1.1 308"));
        assert!(inventory_redirect.contains("location: /inventory/"));
        assert!(inventory.ends_with("Inventory"));
        assert!(report.ends_with("Report"));
        assert!(unexpected_host.starts_with("HTTP/1.1 421"));
        assert!(TcpListener::bind(address).is_ok());
    });
}
