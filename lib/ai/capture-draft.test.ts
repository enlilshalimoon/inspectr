// Capture's writer must see the photo bytes and use the same gating as /try.
// A fake model stands in for Anthropic. No client, property, or homeowner data.
import { test } from "node:test";
import assert from "node:assert/strict";
import { draftFindingsFromImage, type PhotoModelCreate } from "./anthropic";
import { photoFindingsToDrafts, visionFromPhotoFindings } from "./capture-draft";
import { PHOTO_FINDING_SYSTEM_PROMPT, PHOTO_FINDING_USER_PROMPT } from "./prompts";

function jpeg(payload: string): Buffer {
  return Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.from(payload)]);
}

function reply(body: unknown) {
  return {
    stop_reason: "end_turn" as const,
    content: [{ type: "text", text: JSON.stringify(body) }],
  };
}

const longEvidence = "A discrete failure is visible in the center of the frame, not shade or texture.";

test("Capture sends the photo bytes at temperature 0 and keeps a voice note and section tag", async () => {
  const buf = jpeg("capture-photo-bytes");
  let seen: Parameters<PhotoModelCreate>[0] | undefined;
  const create: PhotoModelCreate = async (params) => {
    seen = params;
    return reply({
      primary_subject: "electrical panel and water heater",
      evidence: longEvidence,
      result: "defect",
      findings: [
        {
          section: "water_heater",
          severity: "minor_repair",
          title: "Corrosion at supply fittings",
          description: "Rust is visible on the supply fittings.",
          recommended_action: "Recommend a licensed plumber evaluate and repair.",
          confidence: 0.8,
          evidence: longEvidence,
        },
        {
          section: "electrical",
          severity: "safety_hazard",
          title: "Open knockout in the panel",
          description: "A panel knockout is open.",
          recommended_action: "Recommend a licensed electrician evaluate and repair.",
          confidence: 0.92,
          evidence: "An open knockout is visible on the deadfront, with the enclosure behind it.",
        },
      ],
    });
  };

  const parsed = await draftFindingsFromImage(buf, create, {
    sectionHint: "electrical",
    transcript: "Double check the open knockout and the rust on the fittings. It is two issues.",
    property_context: { year_built: 1998, sqft: 1800, property_type: "single_family" },
  });

  assert.ok(seen);
  assert.equal(seen.temperature, 0);
  assert.equal(seen.system, PHOTO_FINDING_SYSTEM_PROMPT);
  const content = seen.messages[0].content;
  assert.ok(Array.isArray(content));
  const image = content.find((block) => block.type === "image");
  assert.ok(image && image.type === "image" && image.source.type === "base64");
  assert.equal(image.source.data, buf.toString("base64"));
  const text = content.find((block) => block.type === "text");
  assert.ok(text && text.type === "text");
  assert.match(text.text, /tagged this photo as "electrical"/);
  assert.match(text.text, /open knockout and the rust/);
  assert.match(text.text, /built 1998/);
  assert.doesNotMatch(text.text, /Vision analysis/);

  const drafts = photoFindingsToDrafts(parsed, "interior");
  assert.equal(drafts.length, 2);
  assert.equal(drafts[0].section, "electrical");
  assert.equal(drafts[0].severity, "safety_hazard");
  assert.equal(drafts[1].section, "water_heater");
  assert.equal(drafts[1].title, "Corrosion at supply fittings");

  const vision = visionFromPhotoFindings(parsed, "interior");
  assert.equal(vision.section, "electrical");
  assert.equal(vision.visible_defects.length, 2);
  assert.equal(vision.primary_subject, "electrical panel and water heater");
});

test("a no-defect Capture reply is one info draft and still includes the image", async () => {
  const buf = jpeg("intact-panel");
  let imageData = "";
  const parsed = await draftFindingsFromImage(
    buf,
    async (params) => {
      const content = params.messages[0].content;
      assert.ok(Array.isArray(content));
      const image = content.find((block) => block.type === "image");
      assert.ok(image && image.type === "image" && image.source.type === "base64");
      imageData = image.source.data;
      return reply({
        result: "no_defect",
        primary_subject: "electrical panel",
        evidence: "The deadfront is on, breakers are seated, and no open knockout is visible.",
        findings: [
          {
            section: "electrical",
            severity: "major_repair",
            title: "Electrical panel: no defect visible in photo",
            description: "The panel looks serviceable in this photo.",
            recommended_action: "Replace the panel.",
            confidence: 0.9,
            evidence: "The deadfront is on and the breakers are seated.",
          },
        ],
      });
    },
    { sectionHint: "electrical" },
  );

  assert.equal(imageData, buf.toString("base64"));
  const drafts = photoFindingsToDrafts(parsed, "interior");
  assert.equal(parsed.result, "no_defect");
  assert.equal(drafts.length, 1);
  assert.equal(drafts[0].severity, "info");
  assert.equal(drafts[0].recommended_action, "");
  assert.equal(drafts[0].section, "electrical");
  const vision = visionFromPhotoFindings(parsed, "interior");
  assert.deepEqual(vision.visible_defects, []);
});

test("unclear and low-confidence Capture replies do not become published defects", async () => {
  const unclear = await draftFindingsFromImage(jpeg("blur"), async () =>
    reply({
      result: "unclear",
      primary_subject: "unknown",
      evidence: "The frame is a grey blur.",
      findings: [
        {
          section: "interior",
          severity: "major_repair",
          title: "Photo unclear",
          description: "The photo is too blurry to judge. A closer, lit photo would settle it.",
          recommended_action: "Recommend a structural engineer evaluate.",
          confidence: 0.2,
        },
      ],
    }),
  );
  const unclearDrafts = photoFindingsToDrafts(unclear, "interior");
  assert.equal(unclear.result, "unclear");
  assert.equal(unclearDrafts.length, 1);
  assert.equal(unclearDrafts[0].severity, "info");
  assert.equal(unclearDrafts[0].recommended_action, "");

  const weak = await draftFindingsFromImage(jpeg("shade"), async () =>
    reply({
      result: "defect",
      primary_subject: "roof",
      evidence: "Maybe shade.",
      findings: [
        {
          section: "roof",
          severity: "major_repair",
          title: "Possible granule loss",
          description: "The shingles look slightly lighter.",
          recommended_action: "Recommend a qualified roofing contractor evaluate and replace.",
          confidence: 0.4,
          evidence: "Lighter patches that might be shade.",
        },
      ],
    }),
  );
  const weakDrafts = photoFindingsToDrafts(weak, "roof");
  assert.equal(weak.result, "unclear");
  assert.equal(weakDrafts.length, 1);
  assert.equal(weakDrafts[0].severity, "info");
  assert.equal(visionFromPhotoFindings(weak, "roof").visible_defects.length, 0);
});

test("an empty Capture context uses the same user text as /try", async () => {
  let text = "";
  await draftFindingsFromImage(jpeg("same-as-try"), async (params) => {
    const content = params.messages[0].content;
    assert.ok(Array.isArray(content));
    const block = content.find((item) => item.type === "text");
    assert.ok(block && block.type === "text");
    text = block.text;
    return reply({
      result: "no_defect",
      evidence: "The surface looks intact and evenly lit.",
      findings: [
        {
          section: "interior",
          severity: "info",
          title: "Painted wall: no defect visible in photo",
          description: "The paint is continuous. No defect is visible.",
          recommended_action: "",
          confidence: 0.8,
        },
      ],
    });
  });
  assert.equal(text, PHOTO_FINDING_USER_PROMPT);
});
