// The School app uses these same messages. Count only the work the server
// recorded for this attempt. Earlier servers do not return a count.
export function receiptText(receipt?: { answered: number; total: number } | null): string {
  if (!receipt) return '';
  const { answered, total } = receipt;
  return `Answers received for ${answered} of ${total} ${total === 1 ? 'question' : 'questions'}.`;
}

export const deadlineNote = 'Time ran out. Only answers received in time were included. Tell your invigilator if you had trouble sending an answer.';
