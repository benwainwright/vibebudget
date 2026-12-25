import ts from 'typescript';

export interface ImportedNames {
  specifier: string;
  names: string[] | 'all';
}

export interface ReExport extends ImportedNames {
  isStar: boolean;
}

export interface ModuleSummary {
  imports: ImportedNames[];
  reExports: ReExport[];
  hasOwnCode: boolean;
  ownExports: Set<string>;
}

const readSpecifier = (node: ts.Expression | undefined) => (node && ts.isStringLiteral(node) ? node.text : '');

const readImport = (node: ts.ImportDeclaration): ImportedNames[] => {
  const specifier = readSpecifier(node.moduleSpecifier);
  const clause = node.importClause;
  if (clause?.phaseModifier === ts.SyntaxKind.TypeKeyword) return [];
  if (!clause || clause.name || !clause.namedBindings || ts.isNamespaceImport(clause.namedBindings)) return [{ specifier, names: 'all' }];
  const values = clause.namedBindings.elements.filter((element) => !element.isTypeOnly);
  return values.length === 0 ? [] : [{ specifier, names: values.map(({ propertyName, name }) => (propertyName ?? name).text) }];
};

const readReExport = (node: ts.ExportDeclaration): ReExport[] => {
  const specifier = readSpecifier(node.moduleSpecifier);
  if (specifier === '' || node.isTypeOnly) return [];
  if (!node.exportClause || !ts.isNamedExports(node.exportClause)) return [{ specifier, names: 'all', isStar: true }];
  const names = node.exportClause.elements.map(({ name }) => name.text);
  return [{ specifier, names, isStar: false }];
};

const isExported = (node: ts.Statement) =>
  ts.canHaveModifiers(node) && (ts.getModifiers(node) ?? []).some(({ kind }) => kind === ts.SyntaxKind.ExportKeyword);

const readBoundNames = (name: ts.BindingName): string[] =>
  ts.isIdentifier(name)
    ? [name.text]
    : name.elements.flatMap((element) => (ts.isBindingElement(element) ? readBoundNames(element.name) : []));

const readDeclaredNames = (node: ts.Statement): string[] => {
  if (ts.isVariableStatement(node)) return node.declarationList.declarations.flatMap(({ name }) => readBoundNames(name));
  if (ts.isFunctionDeclaration(node) || ts.isClassDeclaration(node) || ts.isEnumDeclaration(node)) return node.name ? [node.name.text] : [];
  return [];
};

const readOwnExports = (node: ts.Statement): string[] => {
  if (isExported(node)) return readDeclaredNames(node);
  if (!ts.isExportDeclaration(node) || node.moduleSpecifier || !node.exportClause || !ts.isNamedExports(node.exportClause)) return [];
  return node.exportClause.elements.map(({ name }) => name.text);
};

const findDynamicImports = (node: ts.Node): ImportedNames[] => {
  const isDynamicImport = ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword;
  const own: ImportedNames[] = isDynamicImport ? [{ specifier: readSpecifier(node.arguments[0]), names: 'all' }] : [];
  const nested: ImportedNames[] = [];
  ts.forEachChild(node, (child) => {
    nested.push(...findDynamicImports(child));
  });
  return [...own, ...nested];
};

export const readModule = (path: string, source: string): ModuleSummary => {
  const file = ts.createSourceFile(path, source, ts.ScriptTarget.Latest, false);
  const statements = [...file.statements];
  return {
    imports: [
      ...statements.filter((node) => ts.isImportDeclaration(node)).flatMap((node) => readImport(node)),
      ...findDynamicImports(file),
    ],
    reExports: statements.filter((node) => ts.isExportDeclaration(node)).flatMap((node) => readReExport(node)),
    hasOwnCode: statements.some((node) => !ts.isImportDeclaration(node) && !(ts.isExportDeclaration(node) && node.moduleSpecifier)),
    ownExports: new Set(statements.flatMap((node) => readOwnExports(node))),
  };
};
