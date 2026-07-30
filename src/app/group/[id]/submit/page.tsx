import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { formatWeekStart } from "@/lib/rotation";
import Link from "next/link";
import { SubmitForm } from "./SubmitForm";

export default async function SubmitPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/");

  const [{ data: membership }, { data: group }] = await Promise.all([
    supabase
      .from("group_members")
      .select("user_id")
      .eq("group_id", id)
      .eq("user_id", user.id)
      .maybeSingle(),
    supabase.from("groups").select("timezone").eq("id", id).single(),
  ]);

  if (!membership) redirect("/dashboard");

  const todayWeekStr = formatWeekStart(new Date(), group?.timezone ?? "UTC");
  const requestedWeek = typeof sp.week === "string" ? sp.week : todayWeekStr;
  // Clamp to current week — don't allow submitting for future weeks
  const weekStr = requestedWeek > todayWeekStr ? todayWeekStr : requestedWeek;
  const isPastWeek = weekStr < todayWeekStr;
  const backHref = `/group/${id}${isPastWeek ? `?week=${weekStr}` : ""}`;

  const { data: workout } = await supabase
    .from("workouts")
    .select("id, title, description, metric_type")
    .eq("group_id", id)
    .eq("week_start_date", weekStr)
    .maybeSingle();

  if (!workout) redirect(backHref);

  const { data: existing } = await supabase
    .from("submissions")
    .select("value, notes, rx")
    .eq("workout_id", workout.id)
    .eq("user_id", user.id)
    .maybeSingle();

  // Backfilling a past week only fills a gap — already-logged results stay admin-editable only
  if (isPastWeek && existing) redirect(backHref);

  return (
    <main className="mx-auto max-w-lg px-4 py-6 sm:px-6 space-y-6">
      <div className="flex items-center gap-3">
        <Link href={backHref} className="text-sm text-zinc-500 underline hover:text-zinc-900">
          ← Back
        </Link>
        <h1 className="text-2xl font-bold">{isPastWeek ? "Add your result" : "Log your result"}</h1>
      </div>

      <SubmitForm groupId={id} workout={workout} existing={existing} />
    </main>
  );
}
