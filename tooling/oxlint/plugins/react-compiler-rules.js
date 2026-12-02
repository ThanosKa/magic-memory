const REACT_MODULES = new Set(["react"]);
const MEMO_APIS = new Set(["memo", "useMemo", "useCallback"]);

function propertyName(node) {
  if (!node.computed && node.property.type === "Identifier")
    return node.property.name;
  if (node.computed && node.property.type === "Literal")
    return String(node.property.value);
  return null;
}

function importedName(specifier) {
  return specifier.imported.type === "Identifier"
    ? specifier.imported.name
    : String(specifier.imported.value);
}

const noManualMemo = {
  meta: {
    type: "problem",
    messages: {
      manualMemo:
        "React Compiler memoizes for you, so `{{name}}` is banned. Write the plain value, function or component. If the compiler skips this component, fix what it reports instead of memoizing by hand.",
    },
  },
  create(context) {
    const reactNamespaces = new Set();
    return {
      ImportDeclaration(node) {
        if (!REACT_MODULES.has(node.source.value)) return;
        for (const specifier of node.specifiers) {
          if (specifier.type === "ImportSpecifier") {
            const name = importedName(specifier);
            if (MEMO_APIS.has(name))
              context.report({
                node: specifier,
                messageId: "manualMemo",
                data: { name },
              });
          } else {
            reactNamespaces.add(specifier.local.name);
          }
        }
      },
      ExportNamedDeclaration(node) {
        if (!node.source || !REACT_MODULES.has(node.source.value)) return;
        for (const specifier of node.specifiers) {
          const name =
            specifier.local.type === "Identifier"
              ? specifier.local.name
              : String(specifier.local.value);
          if (MEMO_APIS.has(name))
            context.report({
              node: specifier,
              messageId: "manualMemo",
              data: { name },
            });
        }
      },
      VariableDeclarator(node) {
        if (node.id.type !== "ObjectPattern") return;
        if (node.init?.type !== "Identifier") return;
        if (!reactNamespaces.has(node.init.name)) return;
        for (const property of node.id.properties) {
          if (property.type !== "Property") continue;
          const name =
            property.key.type === "Identifier"
              ? property.key.name
              : String(property.key.value);
          if (MEMO_APIS.has(name))
            context.report({
              node: property,
              messageId: "manualMemo",
              data: { name },
            });
        }
      },
      MemberExpression(node) {
        if (node.object.type !== "Identifier") return;
        if (!reactNamespaces.has(node.object.name)) return;
        const name = propertyName(node);
        if (name && MEMO_APIS.has(name))
          context.report({
            node,
            messageId: "manualMemo",
            data: { name: `${node.object.name}.${name}` },
          });
      },
    };
  },
};

const plugin = {
  meta: { name: "react-compiler" },
  rules: {
    "no-manual-memo": noManualMemo,
  },
};

export default plugin;
