const REACT_MODULES = new Set(["react"]);
const EFFECT_APIS = new Set([
  "useEffect",
  "useLayoutEffect",
  "useInsertionEffect",
]);

const MESSAGE =
  "useEffect is banned. Compute derived values during render, put event logic in the handler, fetch data with the query library, reset state with key, and sync with outside systems through useSyncExternalStore or useMountEffect.";

function keyName(node) {
  if (node.type === "Identifier") return node.name;
  if (node.type === "Literal") return String(node.value);
  return null;
}

function propertyName(node) {
  if (!node.computed && node.property.type === "Identifier")
    return node.property.name;
  if (node.computed && node.property.type === "Literal")
    return String(node.property.value);
  return null;
}

function isReactRequire(node) {
  return (
    node?.type === "CallExpression" &&
    node.callee.type === "Identifier" &&
    node.callee.name === "require" &&
    node.arguments[0]?.type === "Literal" &&
    REACT_MODULES.has(node.arguments[0].value)
  );
}

const noUseEffect = {
  meta: {
    type: "problem",
    messages: { banned: MESSAGE },
  },
  create(context) {
    const reactNamespaces = new Set(["React"]);
    const report = (node) => context.report({ node, messageId: "banned" });

    function checkPattern(pattern) {
      for (const property of pattern.properties) {
        if (property.type !== "Property") continue;
        const name = property.computed ? null : keyName(property.key);
        if (name && EFFECT_APIS.has(name)) report(property);
      }
    }

    return {
      ImportDeclaration(node) {
        if (!REACT_MODULES.has(node.source.value)) return;
        if (node.importKind === "type") return;
        for (const specifier of node.specifiers) {
          if (specifier.type !== "ImportSpecifier") {
            reactNamespaces.add(specifier.local.name);
            continue;
          }
          if (specifier.importKind === "type") continue;
          const name = keyName(specifier.imported);
          if (name === "default") reactNamespaces.add(specifier.local.name);
          else if (EFFECT_APIS.has(name)) report(specifier);
        }
      },
      ExportNamedDeclaration(node) {
        if (!node.source || !REACT_MODULES.has(node.source.value)) return;
        for (const specifier of node.specifiers) {
          if (EFFECT_APIS.has(keyName(specifier.local))) report(specifier);
        }
      },
      ExportAllDeclaration(node) {
        if (REACT_MODULES.has(node.source.value)) report(node);
      },
      VariableDeclarator(node) {
        const fromRequire = isReactRequire(node.init);
        if (node.id.type === "Identifier") {
          if (fromRequire) reactNamespaces.add(node.id.name);
          return;
        }
        if (node.id.type !== "ObjectPattern") return;
        const fromNamespace =
          node.init?.type === "Identifier" &&
          reactNamespaces.has(node.init.name);
        if (fromRequire || fromNamespace) checkPattern(node.id);
      },
      MemberExpression(node) {
        const fromNamespace =
          node.object.type === "Identifier" &&
          reactNamespaces.has(node.object.name);
        if (!fromNamespace && !isReactRequire(node.object)) return;
        const name = propertyName(node);
        if (name && EFFECT_APIS.has(name)) report(node);
      },
    };
  },
};

const plugin = {
  meta: { name: "react-effects" },
  rules: {
    "no-use-effect": noUseEffect,
  },
};

export default plugin;
