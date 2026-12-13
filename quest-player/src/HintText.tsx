import type { CSSProperties } from 'react';
import './hint-text.css';

export function HintText({ text }: { text: string }) {
  let index = 0;
  return <span className="hint-text">
    <span className="hint-text-readable">{text}</span>
    <span className="hint-text-animated" aria-hidden="true" key={text}>
      {text.split(/(\s+)/u).map((part, partIndex) => (
        /^\s+$/.test(part) ? part : <span className="hint-text-word" key={partIndex}>
          {Array.from(part).map((letter, letterIndex) => (
            <span className="hint-text-letter" key={letterIndex}
              style={{ '--hint-delay': `${Math.min(index++ * 24, 880)}ms` } as CSSProperties}>{letter}</span>
          ))}
        </span>
      ))}
    </span>
  </span>;
}
