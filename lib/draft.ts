import type { Job, Profile } from "./types";
import { PROJECT_BLURBS } from "./extract";

/**
 * Build a short, humanized application email from the CV profile + job.
 * One real project is mentioned; nothing is invented about the job.
 */
export function buildDraft(profile: Profile, job: Job): { subject: string; body: string } {
  const name = profile.name || "Tayyeb Aslam";
  const years = profile.yearsExperience
    ? `${profile.yearsExperience} years`
    : "three years";
  const topSkills = profile.skills.slice(0, 5).join(", ") || "full-stack development";

  const project = profile.highlightProject;
  const projectLine = project && PROJECT_BLURBS[project]
    ? `I recently built ${PROJECT_BLURBS[project]}.`
    : `I recently built full-stack products end to end — backend, frontend and database.`;

  const subject = `Application — ${job.title} at ${job.company}`;

  const body = `Hi ${job.company} team,

I'm ${name}, a full-stack developer with ${years} of experience in ${topSkills}. I'm applying for the ${job.title} role — it matches the work I do every day, and I'd love to build with your team.

${projectLine}

My portfolio is https://tayyabaslam.dev and my CV is attached. I'm available to start immediately and can overlap with US, UK and Gulf working hours.

Thanks for considering my application.

Best regards,
${name}
${profile.email ? `${profile.email}\n` : ""}${profile.phone ? `${profile.phone}` : ""}`.trimEnd();

  return { subject, body };
}
