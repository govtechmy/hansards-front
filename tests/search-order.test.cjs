const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { resolve } = require("node:path");
const { test } = require("node:test");
const { runInNewContext } = require("node:vm");
const React = require("react");
const ts = require("typescript");

test("search follows document order across speech and Roman list matches", () => {
  const ids = ["before_0", "list_roman_0_0", "list_roman_1_0", "after_0"];
  let state;
  let effects = [];
  const scrolled = [];
  const react = {
    ...React,
    useReducer: (reducer, initial) => {
      state ??= initial;
      return [state, action => (state = reducer(state, action))];
    },
    useCallback: callback => callback,
    useMemo: factory => factory(),
    useEffect: effect => effects.push(effect),
  };
  const module = { exports: {} };
  runInNewContext(
    ts.transpileModule(
      readFileSync(
        resolve(__dirname, "../data-catalogue/hansard/search/context.tsx"),
        "utf8"
      ),
      {
        compilerOptions: {
          module: ts.ModuleKind.CommonJS,
          jsx: ts.JsxEmit.ReactJSX,
          esModuleInterop: true,
        },
      }
    ).outputText,
    {
      module,
      exports: module.exports,
      require: name => {
        if (name === "react") return react;
        if (name === "lodash/debounce") return callback => callback;
        return require(name);
      },
      document: { querySelectorAll: () => ids.map(id => ({ id })) },
    }
  );
  const render = () => {
    effects = [];
    const tree = module.exports.SearchProvider({
      children: null,
      value: { onScroll: id => scrolled.push(id) },
    });
    effects.forEach(effect => effect());
    return { store: tree.props.value, events: tree.props.children.props.value };
  };
  const match = id => ({ id, idCount: 0 });
  const initial = render();
  // React runs child item effects before the parent's speech effects.
  initial.events.onUpdateMatchList(ids.slice(1, 3).map(match));
  initial.events.onUpdateMatchList([match(ids[0]), match(ids[3])]);
  render();
  let current = render();
  assert.deepEqual(
    Array.from(current.store.matchedList, item => item.id),
    ids
  );
  assert.equal(current.store.activeId, ids[0]);
  assert.equal(current.store.totalCount, 4);
  for (const expected of [...ids.slice(1), ids[0]]) {
    current.events.onNext();
    assert.equal(state.activeId, expected);
    current = render();
  }
  current.events.onPrev();
  assert.equal(state.activeId, ids[3]);
  current = render();
  current.events.onResetSearch();
  assert.equal(state.activeId, ids[0]);
  assert.deepEqual(scrolled, [...ids.slice(1), ids[0], ids[3]]);

  current.events.onSearchChange("another query");
  current = render();
  current.events.onUpdateMatchList([]);
  render();
  current = render();
  assert.equal(current.store.totalCount, 0);
  assert.equal(current.store.activeId, "");
  assert.equal(current.store.activeCount, 0);
});
