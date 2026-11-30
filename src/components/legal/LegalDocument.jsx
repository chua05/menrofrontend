import { splitLegalPlaceholders } from "../../content/legalDocuments";

function LegalText({ text }) {
  return splitLegalPlaceholders(text).map((part, index) =>
    part.placeholder ? (
      <mark key={index} className="legal-placeholder">{part.text}</mark>
    ) : (
      <span key={index}>{part.text}</span>
    )
  );
}

function LegalBlock({ block }) {
  if (block.type === "list") {
    return (
      <ul>
        {block.items.map((item, index) => (
          <li key={index}>
            {typeof item === "string" ? (
              <LegalText text={item} />
            ) : (
              <>
                <strong>{item.term}:</strong> <LegalText text={item.text} />
              </>
            )}
          </li>
        ))}
      </ul>
    );
  }
  return <p><LegalText text={block.text} /></p>;
}

export default function LegalDocument({ document, showTitle = true, idPrefix = "" }) {
  return (
    <article className="legal-document" aria-label={document.title}>
      {showTitle && <h1>{document.title}</h1>}
      <p className="legal-updated">
        Effective date: <LegalText text={document.effectiveDate} />
      </p>

      {document.intro.map((paragraph, index) => (
        <p key={index} className="legal-intro"><LegalText text={paragraph} /></p>
      ))}

      <nav className="legal-toc" aria-label={`${document.title} contents`}>
        <strong>Contents</strong>
        <ol>
          {document.sections.map((section) => (
            <li key={section.id}>
              <a href={`#${idPrefix}${section.id}`}>{section.heading.replace(/^\d+\.\s*/, "")}</a>
            </li>
          ))}
        </ol>
      </nav>

      {document.sections.map((section) => (
        <section key={section.id} id={`${idPrefix}${section.id}`} className="legal-section">
          <h2>{section.heading}</h2>
          {section.blocks.map((block, index) => <LegalBlock key={index} block={block} />)}
        </section>
      ))}
    </article>
  );
}
