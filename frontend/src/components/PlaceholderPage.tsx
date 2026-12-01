type Props = {
  title: string
}

export default function PlaceholderPage({ title }: Props) {
  return (
    <section>
      <h1>{title}</h1>
      <p>Giao diện đang được phát triển.</p>
    </section>
  )
}
