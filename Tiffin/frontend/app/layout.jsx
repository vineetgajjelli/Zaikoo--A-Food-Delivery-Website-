import "@fontsource-variable/plus-jakarta-sans";
import "@fontsource-variable/inter";
import "./style.css";
import Shell from "../components/Shell";
export const metadata = {
  title: "Zaikoo • Hyderabad food delivery",
  description: "Discover local kitchens and order food across Hyderabad.",
};
export default function Layout({ children }) {
  return (
    <html lang="en">
      <body>
        <Shell>{children}</Shell>
      </body>
    </html>
  );
}
