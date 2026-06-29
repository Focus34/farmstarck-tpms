import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import TpmsApp from "@/components/TpmsApp";

export default async function Home() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .single();

  if (!profile) {
    redirect("/login?error=no_profile");
  }

  if (!profile.is_active) {
    await supabase.auth.signOut();
    redirect("/login?error=deactivated");
  }

  return <TpmsApp currentUser={profile} />;
}
