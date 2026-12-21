import Link from "next/link";

interface AskBoxProps {
  label: string;
  placeholder: string;
  submit: string;
  defaultValue?: string;
  /** Clickable example questions under the box. */
  examples?: readonly string[];
  examplesLabel?: string;
  /** Larger box for the landing page. */
  large?: boolean;
}

export function askHref(question: string): string {
  return `/ask?q=${encodeURIComponent(question)}`;
}

/** A plain GET form to /ask, so asking works before JavaScript has loaded. */
export function AskBox({ label, placeholder, submit, defaultValue = "", examples = [], examplesLabel, large = false }: Readonly<AskBoxProps>) {
  return (
    <div className={large ? "ask-box ask-box-large" : "ask-box"}>
      <form action="/ask" method="get" role="search" aria-label={label} className="ask-form">
        <span className="ask-spark" aria-hidden="true">
          ✦
        </span>
        <input
          type="search"
          name="q"
          aria-label={label}
          placeholder={placeholder}
          defaultValue={defaultValue}
          autoComplete="off"
          maxLength={120}
        />
        <button type="submit" className="ask-submit">
          {submit}
        </button>
      </form>
      {examples.length > 0 && (
        <div className="ask-examples">
          {examplesLabel && <span className="ask-examples-label">{examplesLabel}</span>}
          <ul>
            {examples.map((example) => (
              <li key={example}>
                <Link href={askHref(example)} className="chip">
                  {example}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
