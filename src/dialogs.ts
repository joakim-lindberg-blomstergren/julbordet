import { useEffect, useState } from 'preact/hooks';

/**
 * In-app replacements for window.prompt and window.confirm. The browser's
 * versions cannot be styled and title themselves "<site> says". Call askText
 * from anywhere; the DialogHost mounted in App renders whatever is pending.
 */

export interface TextRequest {
  title: string;
  value: string;
  placeholder?: string;
  submitLabel: string;
  maxLength?: number;
  /** One-tap answers shown as chips under the field. */
  suggestions: string[];
  resolve: (value: string | null) => void;
}

let current: TextRequest | null = null;
const listeners = new Set<(r: TextRequest | null) => void>();

function show(next: TextRequest | null) {
  current = next;
  for (const cb of [...listeners]) cb(next);
}

export function askText(
  title: string,
  value = '',
  opts: { placeholder?: string; submitLabel?: string; maxLength?: number; suggestions?: string[] } = {},
): Promise<string | null> {
  return new Promise((resolve) => {
    show({
      title,
      value,
      placeholder: opts.placeholder,
      submitLabel: opts.submitLabel ?? 'OK',
      maxLength: opts.maxLength,
      suggestions: opts.suggestions ?? [],
      resolve: (v) => {
        show(null);
        resolve(v);
      },
    });
  });
}

/** The pending dialog request, for the host component. */
export function usePendingDialog(): TextRequest | null {
  const [req, setReq] = useState<TextRequest | null>(current);
  useEffect(() => {
    listeners.add(setReq);
    setReq(current);
    return () => {
      listeners.delete(setReq);
    };
  }, []);
  return req;
}
