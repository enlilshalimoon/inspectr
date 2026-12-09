import { test } from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { FindingPhoto, StripPhoto, reviewPhotoSrc } from "./review-photo";

test("a finding photo reserves height and loads lazily", () => {
  const html = renderToStaticMarkup(createElement(FindingPhoto, { photoId: "photo-1", title: "Cracked shingle" }));
  assert.match(html, /loading="lazy"/);
  assert.match(html, /decoding="async"/);
  assert.match(html, /h-40/);
  assert.match(html, /src="\/api\/photos\/photo-1"/);
  assert.match(html, /height="160"/);
  assert.match(html, /width="256"/);
});

test("a failed finding photo offers a retry that a locked fieldset does not disable", () => {
  const html = renderToStaticMarkup(
    createElement(
      "fieldset",
      { disabled: true },
      createElement(FindingPhoto, { photoId: "photo-1", title: "Cracked shingle", failed: true }),
    ),
  );
  assert.match(html, /Photo didn&#x27;t load\. Tap to retry\./);
  assert.match(html, /<a /);
  assert.doesNotMatch(html, /<button/);
});

test("a strip tile says No preview instead of an empty box", () => {
  const missing = renderToStaticMarkup(createElement(StripPhoto, { photoId: null }));
  assert.match(missing, /No preview/);
  assert.doesNotMatch(missing, /<img/);

  const loaded = renderToStaticMarkup(createElement(StripPhoto, { photoId: "photo-2" }));
  assert.match(loaded, /loading="lazy"/);
  assert.match(loaded, /src="\/api\/photos\/photo-2"/);
});

test("retry keeps the photo id and only changes the attempt", () => {
  assert.equal(reviewPhotoSrc("photo-9"), "/api/photos/photo-9");
  assert.equal(reviewPhotoSrc("photo-9", 2), "/api/photos/photo-9?r=2");
});
