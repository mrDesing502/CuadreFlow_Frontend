export function Empty({ title }: { title: string }) {
  return (
    <div className="grid gap-2 rounded-lg border border-dashed p-8 text-center">
      <p className="font-medium">{title}</p>
    </div>
  )
}
