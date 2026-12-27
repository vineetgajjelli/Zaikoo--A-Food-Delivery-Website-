import Discover from "../components/Discover";
import RecentOrders from "../components/RecentOrders";
export const dynamic = "force-dynamic";
export default async function Home() {
  const get = async (path) => {
    const res = await fetch(
      (process.env.INTERNAL_API_URL || process.env.NEXT_PUBLIC_API_URL) + path,
      { cache: "no-store", signal: AbortSignal.timeout(3000) },
    );
    if (res.ok) return res.json();
  };
  const [results, info] = await Promise.all([
    get("/restaurants"),
    get("/discover"),
  ]).catch(() => []);
  return (
    <>
      <RecentOrders />
      <Discover home initial={{ results, info }} />
    </>
  );
}
