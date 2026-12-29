const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { resolve } = require("node:path");
const { test } = require("node:test");

const read = file => readFileSync(resolve(__dirname, "..", file), "utf8");

const keywordSource = read("dashboards/home/keyword/index.tsx");
const keywordFilterSource = read("dashboards/home/keyword/keyword-filter.tsx");
const excerptsSource = read("dashboards/home/excerpts/index.tsx");
const timeseriesSource = read("charts/timeseries.tsx");
const bubbleSource = read("charts/bubble-cloud.tsx");
const highlightSource = read("data-catalogue/hansard/search/highlight.tsx");
const paginatorSource = read("components/Paginator/index.tsx");

test("keyword bar clicks preserve filters and select the bar period", () => {
  assert.ok(
    keywordSource.includes("const handleBarClick = (label: string | number)")
  );
  assert.ok(keywordSource.includes('graf_mula: format(from, "yyyy-MM-dd")'));
  assert.ok(keywordSource.includes('graf_akhir: format(to, "yyyy-MM-dd")'));
  assert.ok(keywordSource.includes('page: ""'));
  assert.ok(
    keywordSource.includes("onClick={chartEmpty ? undefined : handleBarClick}")
  );
});

test("selected graph periods scroll to results without snapping back to the chart", () => {
  assert.ok(keywordSource.includes("if (!selectedDate) return;"));
  assert.ok(
    keywordSource.includes("if (!selectedDate && keyword && ref.current) {")
  );
  assert.ok(
    keywordSource.includes('ref.current.scrollIntoView({ behavior: "smooth"')
  );
});

test("excerpt headings include the selected graph date range", () => {
  assert.ok(excerptsSource.includes("const graphStartDate = formatGraphDate"));
  assert.ok(excerptsSource.includes("graphEndDate !== graphStartDate"));
  assert.ok(
    excerptsSource.includes('t("home:excerpts_on", { count, date: graphDate })')
  );
});

test("chart clicks allow zero periods and pass the selected label", () => {
  assert.ok(timeseriesSource.includes("getElementsAtEventForMode"));
  assert.ok(timeseriesSource.includes("{ intersect: false }"));
  assert.ok(!timeseriesSource.includes("if (!hasData) return;"));
  assert.ok(
    keywordSource.includes("count === 0 && selectedDate && !chartEmpty")
  );
  assert.ok(timeseriesSource.includes("onClick(label, index)"));
});

test("accepting a related search submits the corrected query", () => {
  const handler = keywordFilterSource.match(
    /const handleAcceptSuggestion = \(\) => \{([\s\S]*?)\n  \};/
  );

  assert.ok(handler);
  assert.ok(handler[1].includes("setKeywordQuery(relatedSearch.corrected)"));
  assert.ok(
    handler[1].includes(
      'handleSearch({ q: relatedSearch.corrected, tepat: "", page: "" })'
    )
  );
});

test("clickable bubbles support Enter and Space activation", () => {
  assert.ok(
    bubbleSource.includes('role={node.depth > 0 ? "button" : undefined}')
  );
  assert.ok(bubbleSource.includes("tabIndex={node.depth > 0 ? 0 : undefined}"));
  assert.ok(bubbleSource.includes('e.key === "Enter" || e.key === " "'));
  assert.ok(bubbleSource.includes("e.preventDefault()"));
});

test("highlighted text uses a key on the mapped fragment", () => {
  assert.ok(highlightSource.includes("import { Fragment, useContext"));
  assert.ok(highlightSource.includes("<Fragment key={matchId}>"));
});

test("pagination items keep duplicate ellipses on unique keys", () => {
  assert.ok(paginatorSource.includes("visiblePages?.map((page, i)"));
  assert.ok(paginatorSource.includes("key={`${page}-${i}`}"));
});

test("compact excerpt cards disambiguate repeated sitting dates", () => {
  assert.ok(excerptsSource.includes("flatExcerpts.map((sitting, i)"));
  assert.ok(
    excerptsSource.includes(
      "key={`${sitting.date}-${sitting.house}-${sitting.index}-${i}`}"
    )
  );
});
