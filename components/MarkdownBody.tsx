import Markdown from 'react-markdown';

export default function MarkdownBody({ markdown }: { markdown: string }) {
  return (
    <div>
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
