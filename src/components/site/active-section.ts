export interface SectionPosition {
  id: string;
  top: number;
}

/**
 * Pick the last section whose top has crossed the activation line.
 * When the page is at the bottom, force the last section so tall viewports
 * still mark the final navigation item as active.
 */
export function resolveActiveSectionId(
  sections: readonly SectionPosition[],
  activationLine: number,
  initialSectionId: string,
  isAtBottom: boolean,
): string {
  let currentSectionId = initialSectionId;
  for (const section of sections) {
    if (section.top <= activationLine) currentSectionId = section.id;
  }
  if (isAtBottom) currentSectionId = sections.at(-1)?.id ?? currentSectionId;
  return currentSectionId;
}
