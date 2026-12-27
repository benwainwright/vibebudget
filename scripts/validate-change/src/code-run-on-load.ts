import ts from 'typescript';

const isFunction = (node: ts.Node | undefined): node is ts.FunctionLikeDeclaration =>
  node !== undefined &&
  (ts.isArrowFunction(node) ||
    ts.isFunctionExpression(node) ||
    ts.isMethodDeclaration(node) ||
    ts.isAccessor(node));

const isOnlyFunctions = (node: ts.Statement) =>
  ts.isFunctionDeclaration(node) ||
  (ts.isVariableStatement(node) &&
    node.declarationList.declarations.every(({ initializer }) => isFunction(initializer)));

const isPlainExport = (node: ts.Statement) =>
  ts.isExportDeclaration(node) &&
  !(
    node.exportClause &&
    ts.isNamedExports(node.exportClause) &&
    node.exportClause.elements.some(({ propertyName }) => propertyName)
  );

const doesNothingOnLoad = (node: ts.Statement) =>
  ts.isImportDeclaration(node) ||
  isPlainExport(node) ||
  ts.isInterfaceDeclaration(node) ||
  ts.isTypeAliasDeclaration(node) ||
  isOnlyFunctions(node);

const findFunctionBodies = (node: ts.Node): ts.Node[] => {
  if (isFunction(node) && node.body) {
    return [node.body];
  }
  const bodies: ts.Node[] = [];
  ts.forEachChild(node, (child) => {
    bodies.push(...findFunctionBodies(child));
  });
  return bodies;
};

const readWithoutFunctionBodies = (node: ts.Statement, source: string) => {
  let position = node.pos;
  const kept: string[] = [];
  for (const body of findFunctionBodies(node)) {
    kept.push(source.slice(position, body.pos));
    position = body.end;
  }
  return [...kept, source.slice(position, node.end)].join('');
};

export const readCodeRunOnLoad = (statements: readonly ts.Statement[], source: string): string =>
  statements
    .filter((node) => !doesNothingOnLoad(node))
    .map((node) => readWithoutFunctionBodies(node, source).replaceAll(/\s+/g, ' ').trim())
    .join('\n');
