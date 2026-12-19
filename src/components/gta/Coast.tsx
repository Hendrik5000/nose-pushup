import "./hub.css";

export function Coast() {
  return (
    <svg viewBox="0 0 760 240" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id="coastal-sky" x2="0" y2="1">
          <stop stopColor="#525392" />
          <stop offset=".48" stopColor="#e68096" />
          <stop offset=".75" stopColor="#ffc17e" />
          <stop offset=".76" stopColor="#6d688f" />
          <stop offset="1" stopColor="#242447" />
        </linearGradient>
        <g id="coastal-palm" fill="#121931">
          <path d="M-5 170Q9 74 1 4Q17 66 8 170Z" />
          <path d="M0 0Q-43-44-78-7Q-45-21 0 4Q-48-9-53 40Q-31 6 0 6Q-22 24-9 58Q-4 23 5 5Q38 11 56 52Q55 7 11 1Q50-14 78 3Q44-33 9-5Q21-33 48-39Q23-48 5-15Q0-39-29-44Z" />
        </g>
      </defs>
      <rect width="760" height="240" fill="url(#coastal-sky)" />
      <circle cx="542" cy="117" r="64" fill="#ffe1a3" />
      <path
        fill="#695178"
        d="M0 169H291v-21h41v-13h12v10h54v-35h21v44h43v-20h19v35h84v-10h50v-58h12V77h15v76h45v-23h73v54H0Z"
      />
      <path
        fill="#303057"
        d="M0 173H360v-21h36v20h39v-46h17v44h31v-13h22v20h76v-34h18v23h71v-52h25v51h65v20H0Z"
      />
      <path
        className="water-light"
        fill="#ffd7a3"
        d="M493 186h100l-59 4zm24 8h48l-33 4zm-19 9h70l-28 4zm23 10h34l-41 4z"
      />
      <use href="#coastal-palm" transform="translate(671 46) rotate(-8) scale(1.25)" />
      <use href="#coastal-palm" transform="translate(747 92) rotate(14)" />
      <path d="M760 189Q620 198 477 240H760Z" fill="#121931" />
    </svg>
  );
}
