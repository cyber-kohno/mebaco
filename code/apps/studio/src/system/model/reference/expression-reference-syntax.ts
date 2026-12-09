import TypeScript from 'typescript'
import ReferenceLanguage from './reference-language'

namespace ExpressionReferenceSyntax {
  export type Member = {
    root: string
    id: string
    nameNode: TypeScript.Node
    quote: '' | "'" | '"' | '`'
  }

  const getStringQuote = (literal: TypeScript.StringLiteralLike): "'" | '"' | '`' => {
    if (TypeScript.isNoSubstitutionTemplateLiteral(literal)) return '`'
    return literal.getText().startsWith("'") ? "'" : '"'
  }

  const unwrapExpression = (expression: TypeScript.Expression): TypeScript.Expression => {
    while (
      TypeScript.isParenthesizedExpression(expression)
      || TypeScript.isAsExpression(expression)
      || TypeScript.isSatisfiesExpression(expression)
    ) expression = expression.expression
    return expression
  }

  const getObjectProperty = (
    expression: TypeScript.Expression | undefined,
    key: string,
  ): TypeScript.Expression | undefined => {
    if (expression == null) return undefined
    const object = unwrapExpression(expression)
    if (!TypeScript.isObjectLiteralExpression(object)) return undefined
    for (const property of [...object.properties].reverse()) {
      if (TypeScript.isSpreadAssignment(property)) return undefined
      const name = property.name
      if (TypeScript.isComputedPropertyName(name)) {
        if (!TypeScript.isStringLiteralLike(name.expression)) return undefined
        if (name.expression.text !== key) continue
      } else if (!(TypeScript.isIdentifier(name) || TypeScript.isStringLiteral(name)) || name.text !== key) {
        continue
      }
      return TypeScript.isPropertyAssignment(property) ? property.initializer : undefined
    }
    return undefined
  }

  export const hasDynamicHttpStaticSource = (node: TypeScript.CallExpression): boolean => {
    const method = getMember(unwrapExpression(node.expression))
    if (method?.root !== '$httpServer' || method.id !== 'start') return false
    const options = node.arguments[1]
    if (options == null || getMember(node) != null) return false
    const value = unwrapExpression(options)
    if (!TypeScript.isObjectLiteralExpression(value)) return true
    const staticSource = getObjectProperty(options, 'staticSource')
    if (staticSource != null) {
      return unwrapExpression(staticSource).kind !== TypeScript.SyntaxKind.NullKeyword
    }
    return value.properties.some((property) => (
      TypeScript.isSpreadAssignment(property)
      || (TypeScript.isComputedPropertyName(property.name)
        && !TypeScript.isStringLiteralLike(property.name.expression))
      || property.name.getText() === 'staticSource'
      || (TypeScript.isStringLiteralLike(property.name) && property.name.text === 'staticSource')
    ))
  }

  export const getMember = (
    node: TypeScript.Node,
  ): Member | null => {
    if (TypeScript.isCallExpression(node)) {
      const method = getMember(unwrapExpression(node.expression))
      if (method?.root !== '$httpServer' || method.id !== 'start') return null
      const staticSource = getObjectProperty(node.arguments[1], 'staticSource')
      const resourceId = getObjectProperty(staticSource, 'resourceId')
      const assetId = getObjectProperty(staticSource, 'assetId')
      if ((resourceId == null) === (assetId == null)) return null
      const literal = unwrapExpression((resourceId ?? assetId)!)
      if (!TypeScript.isStringLiteralLike(literal)) return null
      return {
        root: resourceId == null ? ReferenceLanguage.httpStaticAssetRoot : ReferenceLanguage.httpStaticResourceRoot,
        id: literal.text,
        nameNode: literal,
        quote: getStringQuote(literal),
      }
    }
    if (
      TypeScript.isPropertyAccessExpression(node)
      && TypeScript.isPropertyAccessExpression(node.expression)
      && TypeScript.isIdentifier(node.expression.expression)
      && node.expression.expression.text === '$storage'
      && node.expression.name.text === 'keyValue'
    ) {
      return {
        root: '$storage.keyValue',
        id: node.name.text,
        nameNode: node.name,
        quote: '',
      }
    }
    if (
      TypeScript.isElementAccessExpression(node)
      && TypeScript.isPropertyAccessExpression(node.expression)
      && TypeScript.isIdentifier(node.expression.expression)
      && node.expression.expression.text === '$storage'
      && node.expression.name.text === 'keyValue'
      && node.argumentExpression != null
      && TypeScript.isStringLiteral(node.argumentExpression)
    ) {
      const literal = node.argumentExpression
      return {
        root: '$storage.keyValue',
        id: literal.text,
        nameNode: literal,
        quote: getStringQuote(literal),
      }
    }
    if (
      TypeScript.isQualifiedName(node)
      && TypeScript.isIdentifier(node.left)
    ) {
      return {
        root: node.left.text,
        id: node.right.text,
        nameNode: node.right,
        quote: '',
      }
    }
    if (
      TypeScript.isPropertyAccessExpression(node)
      && TypeScript.isIdentifier(node.expression)
    ) {
      return {
        root: node.expression.text,
        id: node.name.text,
        nameNode: node.name,
        quote: '',
      }
    }
    if (
      TypeScript.isElementAccessExpression(node)
      && TypeScript.isIdentifier(node.expression)
      && node.argumentExpression != null
      && TypeScript.isStringLiteral(node.argumentExpression)
    ) {
      const literal = node.argumentExpression
      return {
        root: node.expression.text,
        id: literal.text,
        nameNode: literal,
        quote: getStringQuote(literal),
      }
    }
    return null
  }

  export const createNameReplacement = (
    member: Member,
    nextId: string,
  ): string => member.quote.length === 0
    ? nextId
    : `${member.quote}${nextId}${member.quote}`
}

export default ExpressionReferenceSyntax
