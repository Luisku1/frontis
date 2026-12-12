import { isBuiltin } from 'node:module';
import { join, relative } from 'node:path';
import ts from 'typescript';

function dependencies(file: ts.SourceFile) {
  const imports: string[] = [];
  function visit(node: ts.Node) {
    let specifier: ts.Node | undefined;
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) specifier = node.moduleSpecifier;
    if (ts.isExternalModuleReference(node)) specifier = node.expression;
    if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) specifier = node.argument.literal;
    if (ts.isCallExpression(node) && (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
        (ts.isIdentifier(node.expression) && node.expression.text === 'require'))) {
      specifier = node.arguments[0];
      if (!specifier || !ts.isStringLiteralLike(specifier)) throw new Error(`Import calculado en ${file.fileName}`);
    }
    if (specifier && ts.isStringLiteralLike(specifier)) imports.push(specifier.text);
    ts.forEachChild(node, visit);
  }
  visit(file);
  return imports;
}

const transport = /(^|[/.])(http|https|controllers?|routes?|transport)([/.]|$)|^(node:https?|fastify|@fastify)(\/|$)/i;
const infrastructure = /(^|[/.])(infrastructure|infra)([/.]|$)|^(pg|drizzle-orm|react|react-dom)(\/|$)/i;

export function analyze(root: string) {
  const config = ts.getParsedCommandLineOfConfigFile(join(root, 'tsconfig.json'), {}, {
    ...ts.sys, onUnRecoverableConfigFileDiagnostic: (error) => { throw new Error(String(error.messageText)); },
  });
  if (!config || config.errors.length) throw new Error('tsconfig inválido o sin fuentes');
  const local = (path: string) => relative(root, path).replaceAll('\\', '/');
  const graph = new Map<string, string[]>();
  let count = 0;
  for (const path of config.fileNames) {
    const from = local(path);
    if (!/^(apps|packages)\/[^/]+\/src\//.test(from)) continue;
    const code = ts.sys.readFile(path);
    if (code === undefined) throw new Error(`No se pudo leer ${from}`);
    const file = ts.createSourceFile(path, code, ts.ScriptTarget.Latest);
    const edges: string[] = [];
    for (const specifier of dependencies(file)) {
      if (specifier.endsWith('.css')) continue;
      const target = ts.resolveModuleName(specifier, path, config.options, ts.sys).resolvedModule;
      if (!target && !isBuiltin(specifier)) throw new Error(`${from}: sin resolver ${specifier}`);
      edges.push(target && !target.isExternalLibraryImport ? local(target.resolvedFileName) : specifier);
      count++;
    }
    graph.set(from, edges);
  }
  if (!count) throw new Error('Sin dependencias comprobadas');
  const violations: string[] = [];
  for (const [file, edges] of graph) {
    const domain = /\/domain\//i.test(file);
    if (!domain && !/\/(application|services?)\//i.test(file)) continue;
    // Recorrer también intermediarios locales, incluidos archivos de reexportación.
    const reachable = new Set(edges);
    for (const to of reachable) {
      if (transport.test(to) || (domain && infrastructure.test(to))) violations.push(`${file} -> ${to}`);
      for (const next of graph.get(to) ?? []) reachable.add(next);
    }
  }
  return { files: graph.size, count, violations };
}

if (import.meta.main) {
  try {
    const { files, count, violations } = analyze(process.cwd());
    console.log(`${files} fuentes, ${count} dependencias, ${violations.length} infracciones`);
    for (const violation of violations) console.error(violation);
    if (violations.length) process.exitCode = 1;
  } catch (error) {
    console.error('BLOCKED:', error instanceof Error ? error.message : 'Análisis incompleto');
    process.exitCode = 2;
  }
}
