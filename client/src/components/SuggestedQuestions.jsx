const QUESTIONS = [
  "What's my membership status?",
  'Can I renew now?',
  'How much are my dues?',
  'What are my benefits?',
];

export default function SuggestedQuestions({ onPick }) {
  return (
    <div className="suggestions" role="group" aria-label="Suggested questions">
      {QUESTIONS.map((q) => (
        <button key={q} type="button" className="btn suggestion" onClick={() => onPick(q)}>{q}</button>
      ))}
    </div>
  );
}
