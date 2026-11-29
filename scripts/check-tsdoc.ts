import * as fs from 'node:fs';
import * as path from 'node:path';
import * as ts from 'typescript';
import {
  TSDOC_CHECKER_CONFIG,
  TSDOC_CHECKER_MESSAGES,
  TSDOC_CHECKER_PATTERNS,
} from './check-tsdoc.constants';

interface MissingTsDocIssue {
  filePath: string;
  line: number;
  name: string;
}

/**
 * Determina si un archivo TypeScript debe ser excluido de la validación de TSDoc.
 *
 * @param fileName - Nombre del archivo a evaluar.
 * @returns `true` si el archivo coincide con alguno de los sufijos ignorados.
 */
function isIgnoredFile(fileName: string): boolean {
  return TSDOC_CHECKER_CONFIG.IGNORED_SUFFIXES.some((suffix) => fileName.endsWith(suffix));
}

/**
 * Recorre recursivamente un directorio y recolecta todos los archivos `.ts` auditables.
 *
 * @param directory - Ruta absoluta del directorio raíz a inspeccionar.
 * @returns Arreglo ordenado de rutas absolutas de archivos TypeScript.
 */
function collectTypeScriptFiles(directory: string): string[] {
  const entries = fs.readdirSync(directory, { withFileTypes: true });
  const collected: string[] = [];

  for (const entry of entries) {
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      collected.push(...collectTypeScriptFiles(fullPath));
    } else if (
      entry.isFile() &&
      entry.name.endsWith(TSDOC_CHECKER_CONFIG.TS_EXTENSION) &&
      !isIgnoredFile(entry.name)
    ) {
      collected.push(fullPath);
    }
  }

  return collected.sort();
}

/**
 * Verifica si un nodo del AST posee un bloque TSDoc válido (`/** ... *\/`) inmediatamente antes.
 *
 * @param sourceText - Contenido fuente completo del archivo.
 * @param node - Nodo AST a validar.
 * @returns `true` si existe al menos un bloque TSDoc no vacío precediendo al nodo.
 */
function hasValidTsDoc(sourceText: string, node: ts.Node): boolean {
  const commentRanges = ts.getLeadingCommentRanges(sourceText, node.getFullStart());
  if (!commentRanges || commentRanges.length === 0) {
    return false;
  }

  return commentRanges.some((range) => {
    if (range.kind !== ts.SyntaxKind.MultiLineCommentTrivia) {
      return false;
    }

    const rawComment = sourceText.slice(range.pos, range.end);
    if (
      !rawComment.startsWith(TSDOC_CHECKER_CONFIG.TSDOC_PREFIX) ||
      rawComment.startsWith(TSDOC_CHECKER_CONFIG.DECORATIVE_COMMENT_PREFIX)
    ) {
      return false;
    }

    const cleanedContent = rawComment
      .replace(TSDOC_CHECKER_PATTERNS.STRIP_COMMENT_MARKERS, '')
      .trim();
    return cleanedContent.length > 0;
  });
}

/**
 * Obtiene el nombre legible de una declaración de función o método.
 *
 * @param node - Nodo de función o método en el AST.
 * @param sourceFile - Archivo fuente parseado por TypeScript.
 * @returns Nombre de la función o etiqueta de función anónima.
 */
function getCallableName(
  node: ts.FunctionDeclaration | ts.MethodDeclaration,
  sourceFile: ts.SourceFile,
): string {
  if (node.name) {
    return node.name.getText(sourceFile);
  }
  return TSDOC_CHECKER_CONFIG.ANONYMOUS_LABEL;
}

/**
 * Audita un archivo TypeScript en busca de funciones y métodos sin bloque TSDoc.
 *
 * @param absolutePath - Ruta absoluta del archivo a analizar.
 * @param rootDir - Directorio raíz del repositorio para mostrar rutas relativas.
 * @returns Lista de funciones o métodos sin TSDoc en el archivo.
 */
function inspectFile(absolutePath: string, rootDir: string): MissingTsDocIssue[] {
  const sourceText = fs.readFileSync(absolutePath, TSDOC_CHECKER_CONFIG.ENCODING);
  const sourceFile = ts.createSourceFile(absolutePath, sourceText, ts.ScriptTarget.ES2022, true);
  const relativePath = `/${path.relative(rootDir, absolutePath).split(path.sep).join('/')}`;
  const issues: MissingTsDocIssue[] = [];

  const visit = (node: ts.Node): void => {
    if (ts.isFunctionDeclaration(node) && node.body) {
      if (!hasValidTsDoc(sourceText, node)) {
        const { line } = sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile));
        issues.push({
          filePath: relativePath,
          line: line + 1,
          name: getCallableName(node, sourceFile),
        });
      }
    } else if (ts.isMethodDeclaration(node) && node.body) {
      if (!hasValidTsDoc(sourceText, node)) {
        const { line } = sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile));
        const parentName =
          ts.isClassDeclaration(node.parent) && node.parent.name
            ? `${node.parent.name.getText(sourceFile)}.`
            : '';
        issues.push({
          filePath: relativePath,
          line: line + 1,
          name: `${parentName}${getCallableName(node, sourceFile)}`,
        });
      }
    } else if (ts.isVariableStatement(node) && ts.isSourceFile(node.parent)) {
      for (const declaration of node.declarationList.declarations) {
        const init = declaration.initializer;
        if (init && (ts.isArrowFunction(init) || ts.isFunctionExpression(init))) {
          if (!hasValidTsDoc(sourceText, node)) {
            const { line } = sourceFile.getLineAndCharacterOfPosition(
              declaration.getStart(sourceFile),
            );
            issues.push({
              filePath: relativePath,
              line: line + 1,
              name: declaration.name.getText(sourceFile),
            });
          }
        }
      }
    }

    ts.forEachChild(node, visit);
  };

  visit(sourceFile);
  return issues;
}

/**
 * Punto de entrada CLI del validador de TSDoc para `/src`.
 */
function main(): void {
  const rootDir = process.cwd();
  const srcDir = path.join(rootDir, TSDOC_CHECKER_CONFIG.SRC_DIR);
  const files = collectTypeScriptFiles(srcDir);
  const allIssues = files.flatMap((file) => inspectFile(file, rootDir));

  if (allIssues.length > 0) {
    process.stderr.write(TSDOC_CHECKER_MESSAGES.HEADER_FAILED);
    for (const issue of allIssues) {
      process.stderr.write(`  - ${issue.filePath}:${issue.line} -> ${issue.name}\n`);
    }
    process.stderr.write(`${TSDOC_CHECKER_MESSAGES.SUMMARY_PREFIX} ${allIssues.length}\n`);
    process.stderr.write(TSDOC_CHECKER_MESSAGES.SUMMARY_HINT);
    process.exit(TSDOC_CHECKER_CONFIG.EXIT_CODE_ERROR);
  }

  process.stdout.write(
    `${TSDOC_CHECKER_MESSAGES.ALL_VALID_PREFIX} ${files.length} ${TSDOC_CHECKER_MESSAGES.ALL_VALID_SUFFIX}`,
  );
  process.exit(TSDOC_CHECKER_CONFIG.EXIT_CODE_OK);
}

main();
