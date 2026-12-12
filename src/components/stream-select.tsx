import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { normStream, streamsForGrade } from "@/lib/class-match";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";

const NONE = "__none";

export interface StreamSelectProps {
  schoolId: string | undefined;
  grade: string;
  /** Current stream name; blank means no stream. */
  value: string;
  onChange: (stream: string) => void;
  disabled?: boolean;
  /** Allow registration to accept stream names not yet listed as classes. */
  allowTyping?: boolean;
}

/** Picks one of the streams the school has set up for a grade, or "No stream". */
export function StreamSelect({ schoolId, grade, value, onChange, disabled = false, allowTyping = false }: StreamSelectProps) {
  const { data } = useQuery({
    queryKey: ["class-streams", schoolId],
    enabled: !!schoolId,
    queryFn: async () => {
      if (!schoolId) throw new Error("Choose a school first.");
      const { data, error } = await supabase.from("classes").select("grade, stream").eq("school_id", schoolId);
      if (error) throw error;
      return data;
    },
  });
  const streams = streamsForGrade(data ?? [], grade);
  const current = normStream(value) === "" ? "" : value.trim();
  const match = streams.find((s) => normStream(s) === normStream(current));
  // A stream saved before the class list was set up stays selectable so nothing is lost on save.
  const options = current && !match ? [...streams, current] : streams;
  return (
    <div className="flex min-w-0 items-center gap-1">
    {allowTyping && <Input aria-label="Stream name" placeholder="No stream" value={value} onChange={(e) => onChange(e.target.value)} disabled={disabled} className="min-w-0" />}
    <Select disabled={disabled} value={current ? (match ?? current) : NONE} onValueChange={(v) => onChange(v === NONE ? "" : v)}>
      <SelectTrigger aria-label={allowTyping ? "Choose stream" : "Stream"} title={allowTyping ? "Choose stream or No stream" : undefined} className={allowTyping ? "w-9 shrink-0 justify-center px-2" : undefined}>{!allowTyping && <SelectValue />}</SelectTrigger>
      <SelectContent>
        <SelectItem value={NONE}>No stream</SelectItem>
        {options.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
      </SelectContent>
    </Select>
    </div>
  );
}
