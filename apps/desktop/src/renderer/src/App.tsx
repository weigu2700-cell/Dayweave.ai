import { brand } from "@dayweave/ui";
import { WeaveMark } from "@dayweave/ui/web/brand";

export function App() {
  return (
    <main>
      <WeaveMark />
      <h1>{brand.name}<span>{brand.suffix}</span></h1>
      <p>家庭桌面 · 开发预览</p>
    </main>
  );
}
