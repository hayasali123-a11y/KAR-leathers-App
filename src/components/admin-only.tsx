export function AdminOnlyNotice({ title, description }: { title: string; description?: string }) {
  return <div>{title}{description}</div>;
}
