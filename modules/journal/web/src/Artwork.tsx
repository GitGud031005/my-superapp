import { colors } from './journal';

export function Moon() {
  return (
    <svg width="36" viewBox="0 0 40 40" fill="#ffe5a8" stroke="currentColor" strokeWidth="1.9"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M17 4C-2 8-1 34 18 36c8 1 15-4 17-11C21 31 9 17 17 4Z" />
      <path d="M27 3q0 8-7 9 7 1 7 9 1-8 8-9-7-1-8-9Z" fill="white" />
      <path d="M36 17v5m-2.5-2.5h5M7 18q-1 6 4 10" strokeWidth="1.5" />
    </svg>
  );
}

export function Face({ mood }: { mood: number }) {
  return (
    <svg viewBox="0 0 36 36" width="34" aria-hidden="true" fill="none" stroke="#292724"
      strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="18" cy="18" r="17" fill={colors[mood]} stroke="none" />
      {mood === 0 ? <path d="M9.5 15q2.6-5.6 5.1 0m6.8 0q2.5-5.6 5.1 0" /> :
        <path d="M12 14.5v1.6m12-1.6v1.6" strokeWidth="2.8" />}
      {mood === 0 && <path d="M12 20q6 1.8 12 0c-1 7-10 7-12 0Z" fill="#292724" />}
      {mood === 1 && <path d="M12 21q6 7.4 12 0" />}
      {mood === 2 && <path d="M14 22h8" />}
      {mood === 3 && <path d="M13 24q5-6 10 0M9 10l4-1.5M27 10l-4-1.5" />}
      {mood === 4 && <path d="M13 24q5-5 10 0M9 10l5.5 2.5M27 10l-5.5 2.5" />}
    </svg>
  );
}

export function Cottage() {
  return (
    <g>
      <circle cx="195" cy="58" r="35" fill="#ffdaac" stroke="none" />
      <path d="M51 66c12-10 18-11 27-10 12-20 34-15 40 0 10-2 16 0 22 6M67 65l40-1m6 0h12"
        strokeWidth="1.2" />
      <path d="M126 27q7 0 10 6 3-8 12-10m-41 9q5 0 7 4 2-5 7-6m122 8q5 0 8 4 1-4 7-6" />
      <path d="M18 98Q84 55 161 85Q230 50 304 89L276 106L92 110Z" fill="white" stroke="none" />
      <path d="M18 98Q84 55 161 85M146 92q79-43 158-3M57 90q31-14 61-9" />
      <path d="M55 101q48-24 122-7 34-12 92-12l34 16-83 14-100 3Z" fill="#dbead7" stroke="none" />
      <path d="M18 107Q114 69 199 103M151 103Q227 72 308 97M46 113Q102 88 166 110"
        fill="#e1edda" />
      <g transform="translate(174 57)">
        <path d="M0 18 15 2l14 15v15L0 35Z" fill="#fffefa" />
        <path d="M15 2 42 1l13 15-26 1Z" fill="#242422" />
        <path d="M29 17l24-1v12l-24 4Z" fill="white" />
        <path d="M-3 20 15 1m-5 32V22h7v10M37 21h4v4h-4zM13 13h3v3h-3Z" fill="#242422" />
        <path d="M31 5v-8h5v8" fill="#242422" />
      </g>
      <path d="M168 94q26-11 64-8" />
      {[ [79, 87, 0.52], [93, 86, 0.35], [240, 85, 0.74], [257, 86, 1], [279, 90, 0.55] ].map(([x,y,s]) => (
        <g key={x} transform={`translate(${x} ${y}) scale(${s})`}>
          <path d="M0-8C-21-6-4-58 0-57S18-8 0-8Z" fill="#242422" />
          <path d="M0 0v-33" strokeWidth="2.5" />
          <path d="M0-10v-27m0 16 4-5m-4 9-4-6" stroke="white" strokeWidth="1.2" />
        </g>
      ))}
      <path d="M126 120c8-16 90-21 52-28l10-3c54 7-34 20-30 32" fill="white" stroke="none" />
      <path d="M120 123c15-19 96-23 58-31m-27 32c5-15 87-28 37-35m7 27q42-16 90-12M5 110l24-9m39 12 19-5m122 13 23-6m15-5 17-2" />
      <path d="M56 99l3-4m2 3 4-5m1 4 3-3m44-4 2-3m2 3 4-4m113 11 2-4m2 4 4-5m1 4 4-4m16 4 4-3m-183 22 9-4m-1 5 7-3m5-2 4-1m59-10 4-2m-44 2 3-3m0 4 3-3" strokeWidth="1.2" />
    </g>
  );
}
