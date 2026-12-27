/** Helpers for pulling the standard sections out of a project write-up. */

const cleanInlineText = (text: string) =>
  text
    .replace(/[#_*`>\[\]]/g, "")
    .replace(/\((.*?)\)/g, "$1")
    .replace(/\s+/g, " ")
    .trim();

const extractSection = (content: string, heading: string) => {
  const escapedHeading = heading.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const regex = new RegExp(`##\\s+${escapedHeading}\\s*([\\s\\S]*?)(?=\\n##\\s+|$)`, "i");

  const match = content.match(regex);
  return match ? match[1].trim() : "";
};

export const getOverview = (content: string) =>
  cleanInlineText(extractSection(content, "Overview"));

export const getWhyItStandsOut = (content: string) =>
  cleanInlineText(extractSection(content, "Why it stands out"));

export const getWorkPoints = (content: string) =>
  extractSection(content, "What I worked on")
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.startsWith("-"))
    .map((line) => cleanInlineText(line.replace(/^-+\s*/, "")))
    .slice(0, 4);
