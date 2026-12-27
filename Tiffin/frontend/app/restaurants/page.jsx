import Discover from "../../components/Discover";
export default async function Page({ searchParams }) {
  const { q } = await searchParams;
  return <Discover key={q} query={q} />;
}
