import { get } from 'svelte/store'
import App from '@system/model/app/app'
import Component from '@system/model/component/component'
import ValueProp from '@system/model/component/value-prop'
import Conditional from '@system/model/directive/conditional'
import Loop from '@system/model/directive/loop'
import FunctionDefinition from '@system/model/function/function-definition'
import SignatureDefinition from '@system/model/type-system/signature/signature-definition'
import TypeExpression from '@system/model/type-system/type-expression'
import ValueTypeDefinition from '@system/model/type-system/value-type-definition'
import TreeNode from '@system/model/tree/tree-node'
import State from '@system/model/variable/state'
import Variable from '@system/model/variable/variable'
import Style from '@system/model/view/style/style'
import Tag from '@system/model/view/tag'
import Text from '@system/model/view/text'
import TreeStore from '@system/workspace/tree/state'

// Run in Studio's browser environment to create the editable project.
export function buildTodoBoard() {
  const root = get(TreeStore.rootNode)
  const child = (id: number, kind: TreeNode.Node['element']['kind']) => {
    const node = TreeNode.findNode(get(TreeStore.rootNode), id)?.children.find((item) => item.element.kind === kind)
    if (!node) throw new Error(`Missing ${kind} under ${id}`)
    return node.id
  }
  const add = TreeStore.addChildAndGetId
  const apps = child(root.id, 'apps')
  const app = add(apps, App.create('team-todo'))
  const declares = child(app, 'declares')
  const components = child(declares, 'components')
  const main = Component.create('TodoBoard')
  const mainId = add(components, main)
  const entry = TreeNode.findNode(get(TreeStore.rootNode), child(app, 'entry'))!
  if (entry.element.kind !== 'entry') throw new Error('Expected Entry')
  TreeStore.updateElement(entry.id, { ...entry.element, componentId: main.componentId })

  const states = child(child(app, 'store'), 'states')
  const taskType = TypeExpression.createObject([
    TypeExpression.createProperty('id', { type: 'number' }),
    TypeExpression.createProperty('title', { type: 'string' }),
    TypeExpression.createProperty('done', { type: 'boolean' }),
  ])
  const tasks = [
    { id: 1, title: '仕様レビューの議事録を共有する', done: false },
    { id: 2, title: 'リリース手順を確認する', done: false },
    { id: 3, title: 'テスト環境の設定を更新する', done: true },
  ]
  for (const [id, valueType, value] of [
    ['tasks', { type: 'array', item: taskType }, JSON.stringify(tasks)],
    ['draft', { type: 'string' }, ''],
    ['filter', { type: 'string' }, 'all'],
  ] as const) {
    add(states, State.create({ id, valueType, nullable: false, initial: { type: 'literal', value } }))
  }

  const functions = child(declares, 'functions')
  add(functions, FunctionDefinition.createInline('remainingCount',
    SignatureDefinition.create(false, [
      SignatureDefinition.createParameter('tasks', { type: 'array', item: taskType }),
    ], ValueTypeDefinition.create({ type: 'number' })),
    { mode: 'code', source: 'return tasks.filter((task) => !task.done).length;' },
  ))
  add(child(mainId, 'retention'), Variable.create('visibleTasks', 'const', { type: 'inferred' },
    "$state.tasks.filter((task) => $state.filter === 'all' || ($state.filter === 'done' ? task.done : !task.done))"))

  const styles = child(child(child(root.id, 'common'), 'declares'), 'styles')
  const defineStyle = (id: string, properties: Record<string, string>) => {
    const style = Style.create(id, Object.entries(properties).map(([property, value]) => ({
      type: 'declaration', property, value: { type: 'literal', value },
    })))
    add(styles, style)
    return style.styleId
  }
  const pageStyle = defineStyle('board-page', {
    'font-family': 'system-ui, sans-serif', 'font-size': '16px', padding: '24px',
    'background-color': '#f2f6f5', color: '#203d39', 'min-height': '100vh', 'box-sizing': 'border-box',
  })
  const cardStyle = defineStyle('task-card', {
    padding: '14px', margin: '8px 0', 'border-radius': '10px', 'background-color': '#ffffff',
    border: '1px solid #cbded9', display: 'flex', 'align-items': 'center', gap: '12px',
  })
  const buttonStyle = defineStyle('board-button', {
    padding: '8px 14px', margin: '4px', 'border-radius': '8px', border: '1px solid #80aaa0',
    'background-color': '#e0f0eb', color: '#174d40', cursor: 'pointer',
  })
  const useStyle = (styleId: string): Tag.StyleApplication[] => [{
    referenceId: crypto.randomUUID(), styleId, arguments: [],
  }]
  const tag = (parent: number, name: Tag.TagName, styles: Tag.StyleApplication[] = [], attributes: Tag.Attribute[] = []) =>
    add(parent, Tag.create(name, '', styles, attributes))
  const literal = (parent: number, value: string) => add(parent, Text.createLiteral(value))
  const formula = (parent: number, value: string) => add(parent, Text.createFormula(value))
  const event = (name: string, source: string): Tag.EventHandler => ({
    type: 'event', name, preventDefault: false, stopPropagation: false, action: { type: 'script', source },
  })
  const attr = (name: string, value: string): Tag.HtmlAttribute => ({
    type: 'attribute', name, value: { type: 'literal', value },
  })
  const button = (parent: number, title: string, source: string) => {
    const id = tag(parent, 'button', useStyle(buttonStyle), [attr('type', 'button'), event('click', source)])
    literal(id, title)
    return id
  }

  const row = Component.create('TaskRow')
  const rowId = add(components, row)
  const props = child(rowId, 'props')
  const taskProp = ValueProp.create('task', taskType)
  add(props, taskProp)
  const rowCard = tag(child(rowId, 'elements'), 'div', useStyle(cardStyle))
  tag(rowCard, 'input', [], [
    attr('type', 'checkbox'), attr('aria-label', '完了を切り替える'),
    { type: 'attribute', name: 'checked', value: { type: 'formula', source: '$props.task.done' } },
    event('change', '$state.tasks = $state.tasks.map((task) => task.id === $props.task.id ? { ...task, done: !task.done } : task);'),
  ])
  formula(tag(rowCard, 'span'), '$props.task.title')
  button(rowCard, '削除', '$state.tasks = $state.tasks.filter((task) => task.id !== $props.task.id);')

  const page = tag(child(mainId, 'elements'), 'main', useStyle(pageStyle))
  literal(tag(page, 'h1'), 'チーム ToDo ボード')
  formula(tag(page, 'p'), "'未完了 ' + $fn.remainingCount($state.tasks) + ' 件 / 全 ' + $state.tasks.length + ' 件'")
  const form = tag(page, 'div')
  tag(form, 'input', [], [
    attr('placeholder', '新しいタスクを入力'), attr('aria-label', '新しいタスク'),
    { type: 'attribute', name: 'value', value: { type: 'formula', source: '$state.draft' } },
    event('input', '$state.draft = $event.target.value;'),
  ])
  button(form, '追加', `const title = $state.draft.trim();
if (title) {
  const id = Math.max(0, ...$state.tasks.map((task) => task.id)) + 1;
  $state.tasks = [...$state.tasks, { id, title, done: false }];
  $state.draft = '';
}`)
  const filters = tag(page, 'div')
  for (const [id, label] of [['all', 'すべて'], ['open', '未完了'], ['done', '完了']]) {
    button(filters, label, `$state.filter = '${id}';`)
  }
  const list = tag(page, 'section')
  const loop = add(list, Loop.createCollection('$var.visibleTasks', 'task', 'index'))
  add(loop, {
    kind: 'component-use', componentId: row.componentId,
    propBindings: [{ kind: 'value', propId: taskProp.propId, source: { type: 'formula', source: '$var.task' } }],
  })
  const empty = add(list, Conditional.create())
  const branch = child(empty, 'if')
  const branchNode = TreeNode.findNode(get(TreeStore.rootNode), branch)!
  if (branchNode.element.kind !== 'if') throw new Error('Expected If')
  TreeStore.updateElement(branch, { ...branchNode.element, condition: '$var.visibleTasks.length === 0' })
  literal(tag(branch, 'p'), '該当するタスクはありません。')
  return { rootNode: get(TreeStore.rootNode), appId: app, mainId, rowId, styleId: cardStyle }
}
