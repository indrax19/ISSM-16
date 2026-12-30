import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import type { QuotationSignatureParty, QuotationSignatures } from "@/integrations/firebase/quotationAPI";
import { CLIENT_SIGNATURE_FIELDS, ISSUER_SIGNATURE_FIELDS, SIGNATURE_INSTRUCTION, formatSignatureDate } from "@/lib/quotationDefaults";

interface Props {
  value: QuotationSignatures;
  issueDate: string;
  onChange: (value: QuotationSignatures) => void;
}

export function QuotationSignatureSection({ value, issueDate, onChange }: Props) {
  const block = (side: "client" | "issuer", fields: [keyof QuotationSignatureParty, string][], date: string) => {
    const titleKey = side === "client" ? "clientTitle" : "issuerTitle";
    return (
      <Card className="min-w-0">
        <CardContent className="space-y-3 p-4">
          <Input className="font-bold uppercase tracking-wide text-primary" value={value[titleKey]} onChange={(event) => onChange({ ...value, [titleKey]: event.target.value })} aria-label={`${side} block heading`} />
          {fields.map(([key, label]) => (
            <label key={key} className="grid grid-cols-1 items-center gap-1 text-sm text-muted-foreground sm:grid-cols-[8.5rem_1fr]">
              <span>{label}</span>
              <Input className="h-9 min-w-0 text-foreground" value={value[side][key]} onChange={(event) => onChange({ ...value, [side]: { ...value[side], [key]: event.target.value } })} />
            </label>
          ))}
          <label className="grid grid-cols-1 items-center gap-1 text-sm text-muted-foreground sm:grid-cols-[8.5rem_1fr]">
            <span>Date</span>
            <Input className="h-9 min-w-0 bg-muted/40 text-foreground" value={date} readOnly />
          </label>
          <div className="h-24 rounded-md border-2 border-dashed p-2 text-xs text-muted-foreground">Signature and company stamp</div>
        </CardContent>
      </Card>
    );
  };

  return (
    <div className="space-y-2">
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {block("client", CLIENT_SIGNATURE_FIELDS, "")}
        {block("issuer", ISSUER_SIGNATURE_FIELDS, formatSignatureDate(issueDate))}
      </div>
      <p className="text-sm text-muted-foreground"><strong className="text-foreground">For the client:</strong> {SIGNATURE_INSTRUCTION}</p>
    </div>
  );
}
