import { useEffect, useRef } from "react";
import { Bold, Underline } from "lucide-react";
import { Button } from "@/components/ui/button";

const escapeHtml = (text: string) =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const BLOCK_TAGS = new Set(["DIV", "P", "LI"]);

// Keeps only <b>, <u> and line breaks; everything else is flattened to escaped text.
export function sanitizeRemarkHtml(html: string): string {
  const doc = new DOMParser().parseFromString(html, "text/html");
  const walk = (node: Node): string => {
    if (node.nodeType === Node.TEXT_NODE) return escapeHtml(node.textContent || "");
    if (node.nodeType !== Node.ELEMENT_NODE) return "";
    const el = node as HTMLElement;
    const inner = Array.from(el.childNodes).map(walk).join("");
    const style = el.style;
    const bold = el.tagName === "B" || el.tagName === "STRONG" || /^(bold|[6-9]00)$/.test(style.fontWeight);
    const underline = el.tagName === "U" || style.textDecoration.includes("underline");
    let out = inner;
    if (bold && out) out = `<b>${out}</b>`;
    if (underline && out) out = `<u>${out}</u>`;
    if (el.tagName === "BR") return "\n";
    if (BLOCK_TAGS.has(el.tagName)) return `${out}\n`;
    return out;
  };
  return Array.from(doc.body.childNodes).map(walk).join("").replace(/\n+$/, "");
}

export function stripRemarkFormatting(html: string): string {
  return sanitizeRemarkHtml(html)
    .replace(/<\/?(b|u)>/g, "")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

export function RemarkText({ html, className }: { html: string; className?: string }) {
  return (
    <p
      className={className}
      style={{ whiteSpace: "pre-wrap" }}
      dangerouslySetInnerHTML={{ __html: sanitizeRemarkHtml(html) }}
    />
  );
}

interface RemarkEditorProps {
  id?: string;
  value: string;
  onChange: (html: string) => void;
  placeholder?: string;
  className?: string;
  ariaLabel?: string;
}

export function RemarkEditor({ id, value, onChange, placeholder, className, ariaLabel }: RemarkEditorProps) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (sanitizeRemarkHtml(el.innerHTML) !== value) {
      el.innerHTML = sanitizeRemarkHtml(value);
    }
  }, [value]);

  const format = (command: "bold" | "underline") => {
    ref.current?.focus();
    document.execCommand(command);
    if (ref.current) onChange(sanitizeRemarkHtml(ref.current.innerHTML));
  };

  return (
    <div className="space-y-1">
      <div className="flex gap-1">
        <Button type="button" size="icon" variant="outline" className="h-8 w-8" aria-label="Bold"
          onMouseDown={(e) => e.preventDefault()} onClick={() => format("bold")}>
          <Bold className="h-4 w-4" />
        </Button>
        <Button type="button" size="icon" variant="outline" className="h-8 w-8" aria-label="Underline"
          onMouseDown={(e) => e.preventDefault()} onClick={() => format("underline")}>
          <Underline className="h-4 w-4" />
        </Button>
      </div>
      <div
        id={id}
        ref={ref}
        role="textbox"
        aria-multiline="true"
        aria-label={ariaLabel}
        data-placeholder={placeholder}
        contentEditable
        suppressContentEditableWarning
        onInput={(e) => onChange(sanitizeRemarkHtml(e.currentTarget.innerHTML))}
        onPaste={(e) => {
          e.preventDefault();
          document.execCommand("insertText", false, e.clipboardData.getData("text/plain"));
        }}
        onKeyDown={(e) => {
          if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "b") { e.preventDefault(); format("bold"); }
          if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "u") { e.preventDefault(); format("underline"); }
        }}
        className={`w-full min-h-24 whitespace-pre-wrap rounded-md border border-input bg-background px-3 py-2 text-base ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 empty:before:text-muted-foreground empty:before:content-[attr(data-placeholder)] ${className || ""}`}
      />
    </div>
  );
}
