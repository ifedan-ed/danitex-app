// A school role and a student's status, in words.
const roles: Record<string, string> = {
  admin: 'Admin', teacher: 'Teacher', house_master: 'House master', gateman: 'Gateman', driver: 'Bus driver',
  bursar: 'Bursar', librarian: 'Librarian', student: 'Student', parent: 'Parent',
};

export function roleWords(role: string): string {
  return roles[role] ?? role;
}

const statuses: Record<string, string> = { active: 'At the school', graduated: 'Graduated', withdrawn: 'Left' };

export function statusWords(status: string): string {
  return statuses[status] ?? status;
}
