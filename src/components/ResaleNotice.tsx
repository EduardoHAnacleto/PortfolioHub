/**
 * The terms the portfolio projects are shown on, stated where a visitor meets
 * them: under their group on the home page, and beside the source link on each
 * project's page.
 */
export default function ResaleNotice({
  plural = false,
  className = "",
}: {
  /** Under the group: "these projects"; on one project's page: "this project". */
  plural?: boolean;
  className?: string;
}) {
  return (
    <p className={`text-xs leading-relaxed text-zinc-500 ${className}`}>
      <span className="mr-2 font-mono text-[10px] uppercase tracking-widest text-zinc-400">
        Notice
      </span>
      Reselling {plural ? "these projects" : "this project"} for production deployment is not
      authorized without my permission.
    </p>
  );
}
