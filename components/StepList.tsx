interface Step {
  text: string;
}

export default function StepList({
  steps,
}: {
  steps: Step[];
}) {
  return (
    <section aria-labelledby="steps-heading" className="mt-8">
      <h2
        id="steps-heading"
        className="text-lg font-semibold tracking-tight"
      >
        Instructions
      </h2>
      <ol role="list" className="mt-3 list-decimal space-y-4 pl-6 marker:text-ink-muted marker:font-medium">
        {steps.map((step, i) => (
          <StepItem key={i} step={step} />
        ))}
      </ol>
    </section>
  );
}

function StepItem({
  step,
  imageSrc,
}: {
  step: Step;
  imageSrc?: string | null;
}) {
  return (
    <li className="text-ink">
      <p>{step.text}</p>
      {imageSrc && (
        <img
          src={imageSrc}
          alt=""
          className="mt-2 rounded"
        />
      )}
    </li>
  );
}
