// Turn a photo-grounded model reply into the rows Capture inserts, and into
// the vision summary stored on photos.ai_analysis. Pure: no network, no
// Supabase. Gating (confidence, evidence length, no_defect, unclear) already
// happened in parsePhotoFindings.

import { resolveSectionType } from "@/lib/inspection/photos";
import type { DraftedFinding } from "@/lib/ai/multi-defect";
import type { PhotoFindingsOutput } from "@/lib/ai/prompts";
import type { SectionType, VisionAnalysis } from "@/lib/supabase/types";

const EQUIPMENT_KEYS = ["make", "model", "serial", "manufacture_date", "specifications"] as const;

export function photoFindingsToDrafts(
  parsed: PhotoFindingsOutput,
  fallbackSection: SectionType,
): DraftedFinding[] {
  return parsed.findings.map((finding) => ({
    section: resolveSectionType(finding.section) ?? fallbackSection,
    severity: finding.severity,
    title: finding.title,
    description: finding.description,
    recommended_action: finding.recommended_action,
    confidence: finding.confidence,
  }));
}

export function visionFromPhotoFindings(
  parsed: PhotoFindingsOutput,
  fallbackSection: SectionType,
): VisionAnalysis {
  const section = resolveSectionType(parsed.findings[0]?.section) ?? fallbackSection;
  const equipment: VisionAnalysis["equipment_data"] = {};
  for (const key of EQUIPMENT_KEYS) {
    const value = parsed.equipment_data?.[key];
    if (typeof value === "string" && value.trim()) equipment[key] = value.trim();
  }
  return {
    primary_subject: parsed.primary_subject || parsed.findings[0]?.title || "inspection photo",
    section,
    visible_defects:
      parsed.result === "defect"
        ? parsed.findings.map((finding) => ({
            defect: finding.title,
            severity_guess: finding.severity,
            confidence: finding.confidence,
          }))
        : [],
    equipment_data: equipment,
    context_notes: parsed.evidence,
  };
}
