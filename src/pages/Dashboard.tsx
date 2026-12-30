import { useAuth } from "@/context/AuthContext";

export default function Dashboard() {
  const { appUser } = useAuth();
  const greeting = new Date().getHours() < 12 ? "Good Morning" : "Good Evening";

  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <h1 className="text-3xl sm:text-4xl font-bold text-foreground text-center">
        {greeting}, {appUser?.fullName}
      </h1>
    </div>
  );
}
