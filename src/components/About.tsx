import Image from "next/image";
import { owner } from "@/config/site";
import { EmailIcon, GitHubIcon, GraduationCapIcon, LinkedInIcon } from "@/components/icons";

const skills: Record<string, string[]> = {
  Frontend: ["Vue.js", "Nuxt.js", "Next.js", "React", "TypeScript", "Tailwind CSS"],
  Backend: [".NET", "C#", "Python", "Node.js", "REST APIs"],
  "Cloud & DevOps": ["AWS", "Azure", "Docker", "Nginx", "Linux", "CI/CD"],
  Database: ["SQL Server", "PostgreSQL", "MySQL", "Redis", "EF Core"],
};

/** Highest first. */
const education = ["Master of Information Technology", "Bachelor of Information Systems"];

export default function About() {
  return (
    <section id="about" className="py-24 px-6 border-t border-zinc-800/50">
      <div className="max-w-6xl mx-auto">
        <p className="text-accent font-mono text-xs tracking-[0.3em] uppercase mb-12">
          About me
        </p>

        {/* Bio row */}
        <div className="flex flex-col md:flex-row gap-10 items-start mb-20">
          <div className="shrink-0">
            {owner.photo ? (
              <Image
                src={owner.photo}
                alt={owner.name}
                width={144}
                height={144}
                className="w-36 h-36 rounded-2xl object-cover border border-zinc-700 ring-2 ring-accent/20"
              />
            ) : (
              <div className="w-36 h-36 rounded-2xl bg-zinc-900 border border-zinc-700 flex items-center justify-center text-zinc-600 ring-2 ring-accent/20">
                <PersonIcon />
              </div>
            )}
          </div>

          <div className="flex-1">
            <h2 className="text-3xl font-bold text-zinc-100 mb-1">{owner.name}</h2>
            <p className="text-accent font-mono text-sm mb-5">{owner.role}</p>
            <p className="text-zinc-400 leading-relaxed max-w-2xl mb-6">{owner.bio}</p>

            <h3 className="text-zinc-500 font-mono text-[10px] tracking-[0.2em] uppercase mb-2">
              Education
            </h3>
            <ul className="flex flex-col gap-2 mb-6">
              {education.map((degree) => (
                <li key={degree} className="flex items-center gap-2.5 text-sm text-zinc-300">
                  <GraduationCapIcon className="w-4 h-4 text-accent shrink-0" />
                  {degree}
                </li>
              ))}
            </ul>

            {/* Each link appears only once it is set in .env */}
            <div className="flex flex-wrap gap-3">
              {owner.githubUrl && (
                <SocialLink href={owner.githubUrl} label="GitHub">
                  <GitHubIcon />
                </SocialLink>
              )}
              {owner.linkedinUrl && (
                <SocialLink href={owner.linkedinUrl} label="LinkedIn">
                  <LinkedInIcon />
                </SocialLink>
              )}
              {owner.email && (
                <SocialLink href={`mailto:${owner.email}`} label={owner.email}>
                  <EmailIcon />
                </SocialLink>
              )}
            </div>
          </div>
        </div>

        {/* Skills */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-8">
          {Object.entries(skills).map(([category, items]) => (
            <div key={category}>
              <p className="text-accent font-mono text-xs tracking-[0.2em] uppercase mb-4">
                {category}
              </p>
              <div className="flex flex-col gap-2">
                {items.map((skill) => (
                  <span
                    key={skill}
                    className="text-sm text-zinc-300 bg-zinc-900 border border-zinc-800 px-3 py-1.5 rounded-lg w-fit hover:border-accent/40 transition-colors"
                  >
                    {skill}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function SocialLink({
  href,
  label,
  children,
}: {
  href: string;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <a
      href={href}
      target={href.startsWith("mailto") ? undefined : "_blank"}
      rel="noopener noreferrer"
      className="flex items-center gap-2 text-sm text-zinc-400 hover:text-zinc-100 border border-zinc-700 hover:border-zinc-500 px-4 py-2 rounded-lg transition-colors"
    >
      {children}
      {label}
    </a>
  );
}

function PersonIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      className="w-14 h-14"
      fill="none"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth={1}
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"
      />
    </svg>
  );
}
