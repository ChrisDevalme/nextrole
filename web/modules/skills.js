const skillList = [
  "Accessibility",
  "Adobe Illustrator",
  "Agile",
  "Analytics",
  "AWS",
  "Brand strategy",
  "Communication",
  "Copywriting",
  "CSS",
  "Data analysis",
  "Design systems",
  "Excel",
  "Figma",
  "Git",
  "Google Analytics",
  "HTML",
  "Interviewing",
  "Java",
  "JavaScript",
  "Leadership",
  "Machine learning",
  "Marketing",
  "Motion design",
  "Node.js",
  "Photoshop",
  "Project management",
  "Prototyping",
  "Python",
  "React",
  "Research",
  "Sales",
  "SEO",
  "SQL",
  "Stakeholder management",
  "Tableau",
  "Typography",
  "TypeScript",
  "User research",
  "Usability testing",
  "UX",
  "Wireframing",
];
export const includesSkill = (body, skill) =>
  new RegExp(
    "(^|[^\\w])" +
      skill.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") +
      "(?=$|[^\\w])",
    "i",
  ).test(body);
export function skills(job) {
  return skillList
    .filter((skill) => includesSkill(job.description, skill))
    .filter(
      (skill, _, all) => skill !== "Research" || !all.includes("User research"),
    );
}
