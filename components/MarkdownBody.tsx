import Markdown from 'react-markdown';

export default function MarkdownBody({ markdown }: { markdown: string }) {
  return (
    <div className="space-y-4 leading-relaxed text-ink-secondary">
      <Markdown
        components={{
          a: ({ href, children }) => (
            <a href={href} className="link-content">{children}</a>
          ),
        }}
      >
        {markdown}
      </Markdown>
    </div>
  );
}
