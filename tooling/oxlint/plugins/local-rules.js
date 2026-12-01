const ALLOWED_COMMENTS = [
  /^\s*(oxfmt|prettier)-ignore\b/,
  /^\s*(oxlint|eslint)-(disable|enable)/,
  /^\s*@(vitest|jest)-environment\s/,
  /^\s*@ts-expect-error\s+\S/,
  /^\s*(@vite-ignore|webpackIgnore:|turbopackIgnore:)/,
  /^\/\s*<reference\s/,
  /\b(copyright|license|SPDX-License-Identifier)\b/i,
];

const FRAMEWORK_FUNCTION_NAMES = [
  "GET",
  "POST",
  "PUT",
  "PATCH",
  "DELETE",
  "HEAD",
  "OPTIONS",
  "generateMetadata",
  "generateViewport",
  "middleware",
  "proxy",
  "onRequestError",
];

const FRAMEWORK_FUNCTION_PATTERNS = [/(^r|R)educer$/];

function isDocOnExport({ comment, sourceCode }) {
  if (comment.type !== "Block" || !comment.value.startsWith("*")) return false;
  const next = sourceCode.getTokenAfter(comment, { includeComments: false });
  return next?.value === "export";
}

const noComments = {
  meta: {
    type: "suggestion",
    schema: [
      {
        type: "object",
        properties: { allowExportDocs: { type: "boolean" } },
        additionalProperties: false,
      },
    ],
    messages: {
      banned:
        "Delete this comment and let the code say it. Allowed: a license header, oxfmt-ignore, oxlint-disable or @ts-expect-error with a reason, a test-environment or bundler pragma, and a triple-slash reference.",
    },
  },
  create(context) {
    const sourceCode = context.sourceCode;
    const allowExportDocs = context.options[0]?.allowExportDocs === true;
    return {
      Program() {
        for (const comment of sourceCode.getAllComments()) {
          if (comment.type === "Shebang") continue;
          if (allowExportDocs && isDocOnExport({ comment, sourceCode }))
            continue;
          if (ALLOWED_COMMENTS.some((pattern) => pattern.test(comment.value)))
            continue;
          context.report({ loc: comment.loc, messageId: "banned" });
        }
      },
    };
  },
};

function positionalParamCount(node) {
  return node.params.filter(
    (param) => param.type !== "Identifier" || param.name !== "this",
  ).length;
}

const objectArguments = {
  meta: {
    type: "suggestion",
    schema: [
      {
        type: "object",
        properties: { allow: { type: "array", items: { type: "string" } } },
        additionalProperties: false,
      },
    ],
    messages: {
      positional:
        "Take one object argument instead of positional params. Exempt: framework signatures, a function typed by its variable, and hot paths listed in this rule's `allow` option.",
    },
  },
  create(context) {
    const allowed = new Set([
      ...FRAMEWORK_FUNCTION_NAMES,
      ...(context.options[0]?.allow ?? []),
    ]);
    const isAllowed = (id) =>
      id?.type === "Identifier" &&
      (allowed.has(id.name) ||
        FRAMEWORK_FUNCTION_PATTERNS.some((pattern) => pattern.test(id.name)));
    const checkAssigned = (node) => {
      const parent = node.parent;
      if (positionalParamCount(node) < 2) return;
      if (parent?.type !== "VariableDeclarator" || parent.init !== node) return;
      if (parent.id.typeAnnotation || isAllowed(parent.id)) return;
      context.report({ node, messageId: "positional" });
    };
    return {
      FunctionDeclaration(node) {
        if (positionalParamCount(node) > 1 && !isAllowed(node.id)) {
          context.report({ node, messageId: "positional" });
        }
      },
      ArrowFunctionExpression: checkAssigned,
      FunctionExpression: checkAssigned,
    };
  },
};

function isReExport(statement) {
  switch (statement.type) {
    case "ImportDeclaration":
    case "ExportAllDeclaration":
      return true;
    case "ExportNamedDeclaration":
      return statement.declaration == null;
    case "ExportDefaultDeclaration":
      return statement.declaration.type === "Identifier";
    case "ExpressionStatement":
      return statement.directive != null;
    default:
      return false;
  }
}

const noBarrelFiles = {
  meta: {
    type: "suggestion",
    messages: {
      barrel:
        "This file only re-exports other files. Import from the real file and delete this one.",
    },
  },
  create(context) {
    return {
      Program(node) {
        const firstExport = node.body.find((statement) =>
          statement.type.startsWith("Export"),
        );
        if (firstExport && node.body.every(isReExport)) {
          context.report({ node: firstExport, messageId: "barrel" });
        }
      },
    };
  },
};

const plugin = {
  meta: { name: "local" },
  rules: {
    "no-barrel-files": noBarrelFiles,
    "no-comments": noComments,
    "object-arguments": objectArguments,
  },
};

export default plugin;
