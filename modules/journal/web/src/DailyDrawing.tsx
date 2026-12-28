import { memo } from 'react';
import { Cottage } from './Artwork';

const ink = '#242422';
const peach = '#ffdaac';
const sage = '#dbead7';
const mist = '#deedf6';
const blush = '#f8d0c8';
const lilac = '#e4dff5';
const butter = '#ffebaf';
const paper = '#fffefa';

function Sky({ x, color = peach, night = false, birds = true }: {
  x: number; color?: string; night?: boolean; birds?: boolean;
}) {
  return (
    <g>
      {night ? (
        <>
          <circle cx={x} cy="49" r="37" fill={color} stroke="none" />
          <path transform={`translate(${x} 46)`} fill={butter} d="M-3-20A20 20 0 1 0 20 6Q-6 10-3-20Z" />
          <path d="M33 51v10m-5-5h10M135 29v10m-5-5h10M250 49v8m-4-4h8M284 30v8m-4-4h8M72 37v4m-2-2h4M174 29v6m-3-3h6" />
        </>
      ) : (
        <>
          <circle cx={x} cy="53" r="34" fill={color} stroke="none" />
          <g transform={x > 155 ? 'translate(34 0)' : 'translate(178 0)'}>
            <path d="M0 62q10-8 22-6C30 35 53 38 60 54q12-2 25 7M12 62l47-1m6 0h8" strokeWidth="1.2" />
            {birds && <path d="M63 20q6 0 10 5 2-7 11-9m-32 9q4 0 6 4 2-5 7-6m28 6q4 0 7 4 1-5 7-6" />}
          </g>
        </>
      )}
    </g>
  );
}

function Trees({ x, y, size = 1, pine = false }: { x: number; y: number; size?: number; pine?: boolean }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${size})`}>
      {[0.6, 1, 0.76].map((s, i) => (
        <g key={i} transform={`translate(${i * 18} 0) scale(${s})`}>
          <path fill={ink} d={pine ? 'M0-55l-9 21 5-2-9 17 7-2-10 15Q0-3 15-7L6-21l6 2-9-17 6 2Z'
            : 'M0-7C-20-4-6-57 0-56S18-6 0-7Z'} />
          <path d="M0 0v-13" strokeWidth="2.6" />
          <path d="M0-8v-30m0 17 5-6m-5 12-5-6" stroke="white" strokeWidth="1.3" />
        </g>
      ))}
    </g>
  );
}

function Hills({ color = sage }: { color?: string }) {
  return (
    <g>
      <path d="M15 96Q79 56 164 85Q226 52 303 89L267 111H68Z" fill="white" stroke="none" />
      <path d="M15 96Q79 56 164 85M140 96q86-44 163-7M43 89q32-14 57-11m6 0 9 1" />
      <path d="M15 106Q89 66 193 99Q243 74 303 96L259 112 95 118Z" fill={color} stroke="none" />
      <path d="M9 109Q93 67 188 98M151 111q88-43 160-12M38 114q68-29 134-6m38 4q44-15 74-9M77 118q26-10 58-8m34 10 33-13m-21 14 17-8" />
      <path d="M50 99l3-4m2 3 5-5m0 5 3-3m56-4 2-4m2 4 3-3m109 9 3-5m0 5 5-6m0 5 4-3m-157 26 9-4m-1 5 6-3m149-7 8-3m6 0 4-2" strokeWidth="1.2" />
    </g>
  );
}

function Water() {
  return (
    <g>
      <path d="M11 86Q70 66 103 83Q148 68 193 84Q238 61 304 85V98H11Z" fill="white" stroke="none" />
      <path d="M9 86q48-19 94-3m-33 7q74-27 130-4m-14 2q59-29 119-2" />
      <path d="M20 94Q145 82 301 92L273 105 210 112 86 117 47 106Z" fill={mist} stroke="none" />
      <path d="M6 90q118-4 305-1M28 96h42m9-1h23m149 3 37-2M51 104l25-1m7 0h9m125 1 28-1m11 1h12M78 113l50-2m48 3 41-2m-96 9 34-1m9 0h12" />
      <path d="M36 99h13m64-4h14m88 0h25m-139 12h23m26 8h19m58-8h14" strokeWidth="1" />
    </g>
  );
}

function Peaks({ color = lilac }: { color?: string }) {
  return (
    <g>
      <path d="M13 96 75 44l26 20 48-46 48 51 34-31 73 58" fill={color} stroke="none" />
      <path d="M13 96 75 44l26 20m-29 29 77-75 60 64m-12-13 34-31 73 58" />
      <path d="M55 61 75 44l18 14-14-3-5 6-7-4ZM114 52l35-34 33 35-24-12-6 9-11-13-9 12-4-4ZM208 59l23-21 24 19-17-6-6 8-7-7Z" fill="white" />
      <path d="M103 69l12-11m-5 13 8-8m31-11 7 10m11-12 8 9m-9-4 5 7m29 8 8-6m34-5 7 6m-194 3 6-5" strokeWidth="1.2" />
    </g>
  );
}

// Each illustration is a fixed composition. The selected local date chooses the page.
const drawings = [
  <Cottage key="cottage" />,

  <g key="sailboat">
    <Sky x={104} color={blush} /><Water />
    <path d="M167 92V15m1 3 21 4-21 5" fill={ink} />
    <path d="M162 27Q127 61 119 82l43-4Zm10 8q26 27 36 49l-36-6Z" fill={paper} />
    <path d="M157 38q-19 23-26 37m43-10 22 6-12-15-10-4Z" fill={peach} />
    <path d="M109 86q58 7 113-1l-19 17-75 1Z" fill={ink} />
    <path d="M122 92q45 5 86-1" stroke="white" />
    <path d="M110 104q10-5 19 0t18-1 18 1 17-1 19 1 19-1m-83 6h24m6-1h15" fill={mist} />
    <Trees x={39} y={83} size={0.45} />
  </g>,

  <g key="balloons">
    <Sky x={219} color={butter} birds={false} /><Hills />
    <Trees x={234} y={91} size={0.66} />
    {[[125, 9, 1, blush], [66, 32, 0.54, mist], [182, 20, 0.65, lilac]].map(([x, y, s, fill]) => (
      <g key={x} transform={`translate(${x} ${y}) scale(${s})`}>
        <path d="M-7 55C-19 42-29 36-28 23-26-8 26-8 28 23 29 38 16 45 7 55Z" fill={String(fill)} />
        <path d="M-3 55C-19 31-18 6 0 1 18 6 18 30 3 55Z" fill={paper} />
        <path d="M0 2v53m-8 0 3 8m13-8-3 8m-11 0H6l-1 8h-10Z" fill={ink} />
      </g>
    ))}
    <path d="M27 105q44-6 71-2m-64-5v12m18-14v10m18-12v10" />
  </g>,

  <g key="windmill">
    <Sky x={210} /><Hills /><Trees x={48} y={89} size={0.69} />
    <path d="M144 96l7-48 25-1 9 48q-21 6-41 1Z" fill={paper} />
    <path d="M146 48l17-19 19 19Zm13 49V84q5-7 10 0v13m-7-34h5v7h-5Z" fill={ink} />
    <g transform="translate(164 46) rotate(33)">
      {[0, 90, 180, 270].map(angle => <path key={angle} transform={`rotate(${angle})`} fill={butter}
        d="M0 0v-43h-9v30h9m-9-8h9m-9-7h9m-9-7h9" />)}
      <circle r="4" fill={ink} />
    </g>
    <path d="M213 97l64-12m-61 8v11m15-14v11m15-14v10m15-13v11m12-13v10" />
  </g>,

  <g key="campsite">
    <Sky x={88} color={butter} /><Peaks /><Hills />
    <Trees x={54} y={95} pine /><Trees x={237} y={88} pine size={0.76} />
    <path d="M96 103l31-49 48 4 31 42-58 6Z" fill={peach} />
    <path d="M96 103l31-49 26 51ZM113 103l14-35 11 36Z" fill={paper} />
    <path d="M127 69v35l-13-1Z" fill={ink} />
    <path d="M122 46l10 16m1-16-9 14m-33 44 37-50m49 4 39 41m-58-7 17-2m-15 7 25-3" />
    <path d="M216 106c-10-8 0-10 1-18 10 10 9 15 3 18Z" fill={blush} />
    <path d="M207 111l21-6m-19 0 19 7" strokeWidth="3" />
  </g>,

  <g key="lighthouse">
    <Sky x={229} color={blush} birds={false} /><Water />
    <path d="M9 92l37-16 31 1 14-9 36 5 19 15 22 9H67Z" fill={sage} />
    <path d="M85 79l7-45h20l9 45Z" fill={paper} />
    <path d="M90 45h24l2 12H88Z" fill={blush} />
    <path d="M85 34h34m-25-1V20h16v13Z" fill={butter} />
    <path d="M89 20l13-10 13 10Zm11 58v-9h6v9m-5-37v-4m0 11v5m1-32v12m-18-5h36v6H84Z" fill={ink} />
    <path d="M31 90l24-8 6 4 12-4m38 5 17 4m-48 0 6-4m102 9q9-6 17 0t16 0m33 14q7-5 15 0" />
  </g>,

  <g key="steam-train">
    <Sky x={98} color={peach} /><Hills color={lilac} />
    <path d="M31 101V73h251v27h-18q-16-37-34 3h-17q-21-44-40 6h-17q-24-52-44-1H95q-20-44-39-7Z" fill={paper} />
    <path d="M26 73h260M37 79h239M68 84h8m37-1h17m35 9h9m49-9h11m11 4h8M101 95h7" />
    <path d="M51 68V48h47v20Zm52 0V48h46v20Zm50 0V41h24v10h35V38h-5v-5h18v5h-5v24l13 6Z" fill={ink} />
    <path d="M57 53h8v9h-8zm14 0h8v9h-8zm14 0h8v9h-8zm24 0h8v9h-8zm14 0h8v9h-8zm14 0h8v9h-8zm22-5h11v10h-11Z" fill={butter} />
    <path d="M213 28q-11 0-15-6c-9 1-11-9-24-7q-18-10-28 0 7 9 25 6 15 9 26 7" fill={mist} />
    {[62, 87, 114, 138, 165, 193, 212].map(x => <circle key={x} cx={x} cy="69" r="4" fill={ink} />)}
    <Trees x={240} y={108} size={0.7} pine />
  </g>,

  <g key="kite">
    <Sky x={218} color={butter} birds={false} /><Hills />
    <Trees x={39} y={97} size={0.8} />
    <path d="M95 96C81 39 170 102 144 59" strokeDasharray="4 3" />
    <g transform="translate(129 31) rotate(-27)">
      <path d="M0-19 22 0 0 32-22 0Z" fill={blush} />
      <path d="M0-19V0h-22Zm0 51V0h22Z" fill={paper} />
      <path d="M0 32q9 15 1 25m-9-21 16 10 1-9-16 8Zm3 13 13 10 2-8-17 6Z" fill={peach} />
    </g>
    <path d="M177 100q46-21 106-17m-101 24q42-21 100-17M187 89v24m21-31v22m20-27v23m20-25v20m20-19v18" strokeWidth="2.5" />
  </g>,

  <g key="whale">
    <Sky x={215} color={peach} birds={false} /><Water />
    <path d="M79 91c-4-34 41-48 83-22q44 29 64 0 2-19-20-26 26-1 32 16 12-16 33-14-23 6-22 24c-10 38-115 47-170 22Z" fill="#bdd8ec" />
    <path d="M81 90q33 10 50-11c4 13 37 18 69 17q-68 22-119-6Z" fill={paper} />
    <path d="M113 71q4 5 9-1m29 10q17 22 30 3M99 95l2 3m7-4 3 6m6-8 5 9m4-13 9 14M65 91q9-6 18 0t18 0m86 9q9-5 18 0t20-1" />
    <path d="M134 56q-7-25-25-21c-14 2-9-15 6-10q14 3 19 31Zm3-3q0-24 17-26c12-2 12 13 0 10q-8-3-17 16Z" fill={mist} />
    <circle cx="129" cy="18" r="3" fill={mist} />
  </g>,

  <g key="chalet">
    <Sky x={203} color={butter} /><Peaks color={mist} /><Hills color={paper} />
    <Trees x={40} y={96} size={0.95} pine /><Trees x={225} y={97} pine />
    <path d="M102 102l39-63 42 4 37 56-43 8Z" fill={ink} />
    <path d="M109 98l32-54 33 59Z" fill={paper} />
    <path d="M127 99V80h24v21m-12-21v20m-9-12h20M138 66h7v7h-7Z" fill={butter} />
    <path d="M168 49l29 46m-21-42 21 33" stroke="white" strokeWidth="1" />
    <path d="M175 43V31h9v16m-4-21q-7-6 2-10m-8 8q-5-5-1-7M85 104l11-5m85 13 33-6" />
  </g>,

  <g key="bicycle">
    <Sky x={89} color={blush} /><Hills /><Trees x={233} y={91} size={0.77} />
    <path d="M41 108q93 8 225 0" strokeWidth="2.4" />
    {[114, 201].map(x => (
      <g key={x} transform={`translate(${x} 85)`}>
        <circle r="24" fill={paper} strokeWidth="3" />
        <path d="M0-24v48M-24 0h48M-17-17l34 34m0-34-34 34" stroke="#b8b8af" strokeWidth="1" />
        <circle r="3" fill={ink} />
      </g>
    ))}
    <path d="M114 85l27-26 14 28-41-2m41 2 35-31-49 3-7-15m67 41-16-48 11-6" strokeWidth="3" />
    <path d="M125 44q10-5 25 0l-16 4ZM191 45h30l-4 12h-22Z" fill={peach} />
    <path d="M202 45l-5-19m11 19 7-23m-9 21 1-27m-1 22q-11-16-14-8 3 6 14 8Zm3-2q14-13 15-6-4 6-15 6Z" fill={sage} />
    <path d="M150 77l10 18h6m-20-18h8" strokeWidth="2.5" />
    <circle cx="155" cy="87" r="6" fill={paper} />
  </g>,

  <g key="lotus">
    <Sky x={207} color={blush} birds={false} /><Water />
    <path d="M148 89q-65-17-89 6 8 18 77 6l-29-5 41-7Zm34 10q24-22 78-9 11 19-71 17l31-10Z" fill={sage} />
    <path d="M157 99q4-8-1-28m-23 25-15-39m70 40 13-52" />
    <path d="M157 80Q135 58 157 28q21 30 0 52Zm-38-11Q101 59 116 42q17 11 3 27Zm80-11q-10-15 6-28 9 17-6 28Z" fill={blush} />
    <path d="M157 81q-36-6-33-37 24 8 33 37Zm0 0q32 0 34-36-26 11-34 36Z" fill={paper} />
    <path d="M157 81q-23-21-53-12 18 20 53 12Zm0 0q31-21 55-12-22 19-55 12Z" fill={blush} />
    <path d="M72 46l27-10M84 42q-28-14-9-15l9 15q-10 29-16 14Z" fill={mist} />
  </g>,

  <g key="barn">
    <Sky x={110} /><Hills color={butter} /><Trees x={240} y={83} size={0.63} />
    <path d="M183 80V38a13 13 0 0 1 26 0v48Z" fill={paper} />
    <path d="M183 41h26m-26 8h26m-26 7h26m-26 7h26" />
    <path d="M91 95V67l13-21 23-10 27 14 11 17v29Z" fill={blush} />
    <path d="M127 36l50 2 24 13 9 14-45 2-11-17Zm38 31 45-2v24l-45 7Z" fill={ink} />
    <path d="M114 94V68h28v27Zm0-26 28 27m-28-1 28-26m-14 0v26m-6-43h12v10h-12Z" fill={paper} />
    <path d="M175 74h8v8h-8zm16-1h9v8h-9Z" fill={butter} />
    <path d="M42 113l15-32m1 24 17-38m-23 25-7-7m6 6 10-2m5-4-5-9m5 9 13-5m151 23 10-30m0 13 7-4m-11 6-6-7" />
  </g>,

  <g key="cable-car">
    <Sky x={199} color={blush} birds={false} /><Peaks color={mist} /><Hills />
    <Trees x={50} y={93} pine size={0.77} /><Trees x={249} y={96} pine size={0.78} />
    <path d="M15 18q135 39 290 3M16 12q133 38 285 3" />
    {[ [108, 35, 1], [225, 36, 0.61] ].map(([x,y,s]) => (
      <g key={x} transform={`translate(${x} ${y}) scale(${s})`}>
        <path d="M-10-1h20M0 0l-5 10 5 6" strokeWidth="3" />
        <path d="M-19 16q-12 5-9 29l6 8h44l6-8q2-27-9-29Z" fill={blush} />
        <path d="M-19 21h38l5 18h-48Zm13 0v18m13-18v18" fill={ink} />
        <path d="M-18 31l4-6m11 6 4-6m11 6 4-6" stroke="white" />
      </g>
    ))}
  </g>,

  <g key="telescope">
    <Sky x={213} color={lilac} night /><Hills color={lilac} />
    <Trees x={40} y={93} size={0.93} /><Trees x={238} y={91} size={0.49} />
    <path d="M112 104l37-48 30 49m-30-50v56m-20-32h35" strokeWidth="3" />
    <g transform="translate(143 53) rotate(-22)">
      <path d="M-44-7h31V7h-31zm-13 3h13v8h-13Z" fill={ink} />
      <path d="M-14-9l58-5v28L-14 9Z" fill={mist} />
      <path d="M35-14h10v28H35ZM-14-9h6V9h-6Z" fill={ink} />
    </g>
    <path d="M61 24l41-13-34 16m-12 0 9-5m-8-1 6 9" />
  </g>,

  <g key="paper-boat">
    <Sky x={92} color={butter} birds={false} /><Water />
    <path d="M37 83Q53 63 77 82m150-8q24-18 54-2" />
    <path d="M75 58l46 43h70l47-42-81 20Z" fill={peach} />
    <path d="M119 73l38-42 40 42-40 6Z" fill={paper} />
    <path d="M157 31v48l40-6Z" fill={blush} />
    <path d="M75 58l82 21 34 22h-70Z" fill={paper} />
    <path d="M121 101l36-22 81-20-47 42Z" fill="#d4e7ed" />
    <path d="M90 103h126m-108 5h34m46-1h16m-93-24 10 10m-2-8 8 8" />
    <path d="M220 29q4-9 11-3 10-8 14 0 0 7-13 13-14-6-12-10Z" fill={blush} />
    <path d="M186 53q20-1 37-15" strokeDasharray="3 4" />
  </g>,

  <g key="sunflowers">
    <Sky x={100} /><Hills />
    <Trees x={43} y={92} size={0.56} />
    {[[117, 65, 0.7], [209, 58, 0.82], [162, 38, 1]].map(([x, y, s]) => (
      <g key={x} transform={`translate(${x} ${y}) scale(${s})`}>
        <path d="M0 72Q6 32 0 0M2 56q-29 0-35-23 29 4 35 23ZM3 45q11-21 31-19-9 20-31 19Z" fill={sage} />
        <path d="M-22 40 1 55m3-10 19-13" />
        {Array.from({ length: 12 }, (_, i) => (
          <path key={i} transform={`rotate(${30 * i})`} d="M0-10Q-13-16 0-30 13-16 0-10Z" fill={butter} />
        ))}
        <circle r="13" fill={ink} />
        <path d="M-6-3l1-1m4 4 1-1m4 5 1-1m-6-10 1-1m6 6 1-1m-12 10 1-1" stroke={peach} />
      </g>
    ))}
  </g>,

  <g key="footbridge">
    <Sky x={200} color={blush} /><Water />
    <path d="M21 97q52-42 83-8L56 104m153-12q45-47 92 3l-37 8Z" fill={sage} />
    <path d="M62 95Q150 3 254 94l-19 1Q150 30 78 98Z" fill={blush} />
    <path d="M63 79Q150-11 252 79M57 84Q150-6 259 85" />
    {[[73, 69], [96, 52], [125, 39], [155, 34], [184, 38], [213, 49], [241, 67]].map(([x, y]) =>
      <path key={x} d={`M${x} ${y - 4}v19`} strokeWidth="3" />)}
    <path d="M40 91q5-21-4-46m1 13 14-12m-12 24-14-10m19 31 7-13" strokeWidth="3" />
    <path d="M15 53Q3 41 20 38q-2-15 14-11 12-16 24 0 21-2 17 13 13 16-14 13-20 8-25-4-16 12-21 4Z" fill={blush} />
    <path d="M15 46q5-7 11-5m14-9 5-4m6 10q6-3 10 2m70 52q21-9 41 0m-58 9q39-15 74 0" />
    <Trees x={260} y={85} size={0.73} />
  </g>,

  <g key="sheep">
    <Sky x={213} color={butter} /><Hills /><Trees x={53} y={87} size={1.1} />
    <path d="M190 88q34-17 89-10m-70 1v13m24-20v14m23-15v14m16-12v13" />
    {[[140, 72, 1.1], [211, 96, 0.66], [85, 96, 0.5]].map(([x, y, s]) => (
      <g key={x} transform={`translate(${x} ${y}) scale(${s})`}>
        <path d="M-16 9v15m7-12v12M12 8v16m7-18v16" strokeWidth="4" />
        <path d="M-29 3q-8-10 3-15-1-11 12-10 7-11 17-3 11-7 16 4 15-1 11 11 10 11-1 16 1 12-12 9-9 7-15 1-10 7-17-1-16 3-14-12Z" fill="white" />
        <path d="M15-10q9-9 18 1l8-1q0 6-7 6 3 20-10 19-10 1-10-18-7 0-7-7Z" fill={ink} />
        <path d="M20-2v2m8-2v2" stroke="white" />
        <path d="M-23-6q5-6 9-2m5-7q5-6 9-1m-11 22q3-4 6-2" />
      </g>
    ))}
  </g>,

  <g key="hammock">
    <Sky x={173} birds={false} /><Water />
    <path d="M19 111Q95 85 158 106q71-21 143 3l-131 13Z" fill={butter} stroke="none" />
    <path d="M19 111Q95 85 158 106q71-21 143 3M49 114l38-4m121 3 34-3" />
    <path d="M84 64q71 41 153 0-72 80-153 0Z" fill={blush} />
    <path d="M106 77q53 34 102 4m-87 9-4 6m10-3-4 6m10-4-4 7m11-5-3 6m10-5-2 6m10-5v6m9-6 1 6m8-6 2 6m7-8 3 6" />
    {[false, true].map(mirror => (
      <g key={String(mirror)} transform={mirror ? 'translate(320 0) scale(-1 1)' : undefined}>
        <path d="M62 102Q95 61 91 33q0 33-19 70Z" fill={ink} />
        <path d="M91 35q-31-26-63 0 27-4 63 0-40-4-45 30 21-25 45-30-28-9-22-26 20 4 22 26 12-36 43-21-27 9-43 21 34-10 42 22-14-13-42-22Z" fill={sage} />
        <circle cx="87" cy="39" r="5" fill={ink} />
        <circle cx="97" cy="38" r="4" fill={ink} />
      </g>
    ))}
  </g>,

  <g key="mushrooms">
    <Sky x={98} color={peach} /><Hills /><Trees x={239} y={90} size={0.78} />
    {[[151, 59, 1], [93, 81, 0.55], [211, 75, 0.68]].map(([x, y, s]) => (
      <g key={x} transform={`translate(${x} ${y}) scale(${s})`}>
        <path d="M-9 0C-6 28-33 48-5 50Q27 55 9 0Z" fill={paper} />
        <path d="M-47 2C-30-49 22-62 48 1Q3 19-47 2Z" fill={blush} />
        <path d="M-47 2Q-4-8 48 1-6 23-47 2Z" fill={paper} />
        <path d="M-16 0l-9 6m17-6-6 8M6 0l6 8m3-8 10 7M-6 21l-4 13m5-6-2 8" />
        <circle cx="-23" cy="-13" r="6" fill="white" />
        <circle cx="1" cy="-28" r="7" fill="white" />
        <circle cx="20" cy="-15" r="5" fill="white" />
      </g>
    ))}
    <path d="M136 111l-14-15 12 7 3-12 4 14 11-7-6 12m35-7 4-13 2 9 8-4" fill={sage} />
  </g>,

  <g key="camper">
    <Sky x={106} color={butter} /><Peaks /><Hills />
    <Trees x={47} y={96} pine /><Trees x={247} y={93} pine size={0.7} />
    <path d="M85 95V57q0-14 15-14h72q15 0 23 11l19 21q10 1 10 13v9H85Z" fill={paper} />
    <path d="M85 78h133q7 3 6 19H85Z" fill={sage} />
    <path d="M94 53h28v19H94Zm36 0h30v19h-30Zm40 0h13l19 19h-32Zm-45-11v-5h38v5Z" fill={ink} />
    <path d="M109 53v19m36-19v19m34-16 8 11" stroke="white" />
    <path d="M91 89h130m-57-43v50m5-16h10M110 37h61m-70-5q18-8 53 0Z" fill={peach} />
    {[113, 194].map(x => <circle key={x} cx={x} cy="97" r="8" strokeWidth="6" fill={paper} />)}
  </g>,

  <g key="fishing">
    <Sky x={209} /><Water /><Trees x={39} y={81} pine size={0.6} />
    <path d="M22 91q57-10 111-6l17 9-114 5Z" fill={peach} />
    <path d="M46 95l87-5m-17-4 7 9m-27-9 7 10m-27-9 6 9m-24-6 5 8M47 100v7m80-11v10" strokeWidth="2.5" />
    <path d="M116 85Q160 1 246 54m-3-2 5 42" />
    <path d="M115 86l21-31" strokeWidth="4" />
    <circle cx="248" cy="95" r="4" fill={blush} />
    <path d="M229 98h37M117 89q14 16 40 1m-5 0q38 4 80-4l-13 16q-26 5-58 0Z" fill={blush} />
    <path d="M153 90q10-10 78-4-40 8-78 4Z" fill={paper} />
    <path d="M204 75l-29 32-14 7 6-11Z" fill={ink} />
  </g>,

  <g key="chapel">
    <Sky x={188} color={lilac} birds={false} /><Hills color={mist} />
    <Trees x={227} y={90} size={0.84} pine /><Trees x={48} y={96} size={0.63} pine />
    <path d="M104 96V58l21-39 20 39v33Zm41-32 24-19 44 16v28l-68 3Z" fill={paper} />
    <path d="M101 57l24-38 23 38Zm44 11 24-23 33 2 20 20Z" fill={ink} />
    <path d="M125 19V5m-6 6h12M117 95V78q8-14 16 0v18Zm43-5V78q4-9 8 0v12m11-1V77q4-9 8 0v12m10-1V77q4-9 8 0v11" fill={butter} />
    <circle cx="125" cy="63" r="4" fill={blush} />
    <path d="M49 105q92-22 203-12m-128 4-33 25m42-26 14 25m32-11 60-8" fill="white" />
  </g>,

  <g key="holiday-tree">
    <Sky x={216} night color={mist} /><Hills color={paper} />
    <Trees x={45} y={90} pine size={0.73} /><Trees x={247} y={93} pine size={0.6} />
    <path d="M150 83h13v25h-13Z" fill={ink} />
    <path d="M156 16l-28 33 12-2-24 25 17-3-26 27q45 10 98-1l-26-26 16 3-23-26 13 4Z" fill={sage} />
    <path d="M156 5l4 9 10 1-8 7 2 9-8-5-9 5 2-10-7-6 10-1Z" fill={butter} />
    <path d="M136 42q15 10 37-5m-49 26q31 15 60-5m-64 28q39 12 72-6" />
    {[[148, 47], [163, 43], [140, 70], [161, 66], [176, 61], [129, 89], [155, 92], [182, 86]].map(([x,y], i) =>
      <circle key={x} cx={x} cy={y} r="3.8" fill={i % 2 ? butter : blush} />)}
    <path d="M81 112V89h32v23ZM180 113V95h36v18Z" fill={blush} />
    <path d="M96 89v23m-15-15h31m84-2v18m-16-10h36M96 89q-17-8-9-11 5-2 9 11 11-19 13-8 0 5-13 8Z" fill={butter} />
  </g>,

  <g key="window-cat">
    <Sky x={200} night color={lilac} />
    <path d="M55 94q50-45 118-12 44-20 90 2l-1 20H55Z" fill={mist} stroke="none" />
    <path d="M55 94q50-45 118-12m-17 8q57-32 107-6M55 110V43Q160-17 263 43v67M61 110V47Q160-10 257 47v63M155 20v89m6-89v89M24 110h273m-260 6h248" />
    <path d="M173 106V85l14-11 14 11v21Zm29 0V95l14-10 16 10v11Z" fill={paper} />
    <path d="M169 86l18-14 16 13m25 10 6-1m-52 3h7v10h-7Zm31 0h5v6h-5Z" fill={ink} />
    <path d="M88 109q-8-18 9-35-13-6-10-30l14 10q7-2 13 0l14-10q4 24-9 31 18 17 10 34Z" fill={ink} />
    <path d="M110 106q-48 0-41 13 4 9 38 4" stroke={ink} strokeWidth="7" />
    <path d="M100 73q8 4 17 0m3 10q7 9 5 18m-34-47 2 6" stroke="white" />
    <path d="M273 111l-4-21h23l-4 21Zm6-21q-23-25-8-23 11 2 8 23Zm3-1q-2-32 8-30 9 5-8 30Zm2-2q12-24 17-13 0 5-17 13Z" fill={sage} />
  </g>,

  <g key="waterfall">
    <Sky x={101} color={butter} /><Peaks color={mist} />
    <path d="M20 96l44-19 13-22 43-3 27 3h50l42-6 20 25 39 16-56 13-130 4Z" fill={sage} />
    <Trees x={79} y={54} size={0.76} pine /><Trees x={205} y={53} size={0.85} pine />
    <path d="M56 107q49-22 93-6l44-5q50-5 85 10l-105 16-58-4Z" fill={mist} stroke="none" />
    <path d="M132 54q25-4 60 1-10 31 12 47l-91 1q29-17 19-49Z" fill={mist} />
    <path d="M140 61q2 15-6 25m18-29-3 27m10-18v29m12-37q-4 18 5 31m5-30 2 16m-69-15-9 17-25 7m121-22 11 19 26 4" />
    <path d="M90 108q6-11 20-7-1-12 16-8 11-15 26 3 12-9 21 1 13-18 26-2 11-5 14 6 17-4 18 5" fill="white" />
    <path d="M38 109h36m32 5h27m10-8h36m9 7h33m17-6h42m-154 14h59" />
  </g>,

  <g key="watermill">
    <Sky x={201} /><Water /><Trees x={53} y={89} size={0.85} /><Trees x={249} y={87} size={0.6} />
    <path d="M91 89V53l29-24 32 24v36Zm61 0V53h54v36Z" fill={paper} />
    <path d="M86 55l34-29 63 1 31 27h-62l-32-25ZM114 46h11v11h-11Zm-10 43V66h15v23Z" fill={ink} />
    <path d="M94 60h55M93 64h55m-12 2v22m-15-42v10" />
    <g transform="translate(185 73)">
      <circle r="32" fill={peach} />
      <circle r="25" fill={paper} />
      {Array.from({ length: 12 }, (_, i) =>
        <path key={i} transform={`rotate(${30 * i})`} d="M0 0v-34h6" strokeWidth="2.6" />)}
      <circle r="6" fill={ink} />
    </g>
    <path d="M150 107q5-6 13-1t19-1 21 1 18-2m-37 9h20m-68-2 11-1" fill={mist} />
  </g>,

  <g key="circus">
    <Sky x={95} color={butter} /><Hills /><Trees x={235} y={87} size={0.58} />
    <path d="M152 33V8l26 6-26 8M94 78V41l-17 6 17 6m117 25V40l19 5-19 7" fill={blush} />
    <path d="M94 67v34q57 12 117-1V67Z" fill={paper} />
    <path d="M94 67v34l17 3V66m80 0v38l20-4V66m-80 3v38h42V67" fill={blush} />
    <path d="M131 107q18-17 21-40 5 27 21 40Z" fill={ink} />
    <path d="M85 66q47-7 67-40 24 34 69 40-7 20-23 5-12 15-23 0-12 16-23 0-12 16-23 0-10 15-22 0-13 14-22-5Z" fill={paper} />
    <path d="M85 66q47-7 67-40-11 24-45 45-13 14-22-5Zm44 5q18-20 23-45v45q-12 16-23 0Zm46 0q-20-28-23-45 18 28 46 45-12 15-23 0Z" fill={blush} />
    <path d="M94 65l-30 39m144-38 33 36" />
  </g>,

  <g key="swans">
    <Sky x={143} color={blush} /><Water />
    <path d="M136 93C142 70 108 56 132 36q17-12 26 7l-10 3c-19 0 10 30-1 47q-48 27-84-26 16 9 34 6 30-6 39 20Z" fill={paper} />
    <path d="M169 94c-16-20 19-49-3-48l-8-3q11-22 28-4c17 23-18 36-6 51 12-24 47-9 68-26-8 34-46 48-79 30Z" fill={paper} />
    <path d="M149 41l11 3-12 4Zm19 0-10 3 9 4Z" fill={peach} />
    <path d="M143 39h1m29 0h1" strokeWidth="3" />
    <path d="M125 91q-12-16-44-10 25 24 44 10Zm63-2q11-12 41-12-18 23-41 12Z" fill={mist} />
    <path d="M93 86l17 4m95-3 13-5M66 101h68m47 0h59M25 100q9-14 4-41m2 35 15-25m236 31-11-38m12 33 6-30" />
    <path d="M29 62l-2-13m20 20 3-9m220 3-2-11m21 14 3-11" strokeWidth="5" />
  </g>,

  <g key="fireworks">
    <path d="M16 102l47-11 45 2 56-21 140 31-119 17-103-7Z" fill={mist} stroke="none" />
    {[[77, 44, 0.83, blush], [174, 32, 0.73, butter], [240, 54, 0.95, lilac]].map(([x,y,s,fill]) => (
      <g key={x} transform={`translate(${x} ${y}) scale(${s})`}>
        <circle r="29" fill={String(fill)} stroke="none" />
        {Array.from({ length: 12 }, (_, i) => (
          <path key={i} transform={`rotate(${i * 30})`} d={i % 2 ? 'M0-8v-13m0-6v-2' : 'M0-12v-18m0-6v-2'} />
        ))}
        <circle r="3" fill={ink} />
      </g>
    ))}
    <path d="M63 101V81h19v20m1 0V66h29v35m1 0V75h23v26m0 0V60l13-16 13 16v41m0 0V77h28v24m0 0V66h18v35m0 0V82h30v18Z" fill={paper} />
    <path d="M18 102q95-3 282-1m-260 5h82m11 1h27m39-1h68m-177 7h32m45 2h64m-104 6h54M149 45V29" />
    {[78, 89].map(y => <path key={y} transform={`translate(0 ${y})`} d="M92 0h10v5H92Zm28 0h7v5h-7Zm25 0h8v5h-8Zm51 0h6v5h-6Z" fill={ink} />)}
    <path d="M147 63h5v6h-5zm24 22h10v7h-10zm48 4h9v6h-9Z" fill={butter} />
  </g>,
];

export const DailyDrawing = memo(function DailyDrawing({ day }: { day: number }) {
  return (
    <svg className="jr-landscape" viewBox="0 0 320 135" fill="none" stroke="#23231f"
      strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {drawings[day - 1]}
    </svg>
  );
});
