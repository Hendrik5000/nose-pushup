export function TrainingPathArt() {
  return (
    <svg
      className="studio-path-art"
      width="188"
      height="102"
      viewBox="0 0 188 102"
      fill="none"
      aria-hidden="true"
    >
      <rect x="4" y="4" width="180" height="94" rx="33" fill="var(--studio-panel)" />
      <circle cx="135" cy="33" r="17" fill="#edac5c" />
      <path
        d="M5 69 44 31 76 60 105 27 149 64 163 50 183 68Q178 98 151 98H37Q8 98 5 69"
        fill="var(--studio-accent)"
        opacity=".23"
      />
      <path
        d="M5 68Q46 40 95 70T183 64Q182 98 150 98H37Q7 98 5 68"
        fill="var(--studio-accent)"
        opacity=".38"
      />
      <path
        d="M54 91Q45 73 80 74T112 60Q108 55 96 53"
        stroke="var(--studio-ink)"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeDasharray="4 7"
      />
      <path
        d="M95 53V22l-21 7 21 7"
        stroke="var(--studio-ink)"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="3"
        fill="var(--studio-panel)"
      />
    </svg>
  );
}
