import 'dotenv/config';
import { db } from './db.ts';

const DEFAULT_ROLES = [
  {
    name: 'student',
    label: 'دانشجو',
    description: 'Platform learner with access to courses, live classes, and discussions',
  },
  {
    name: 'instructor',
    label: 'استاد',
    description: 'Language instructor who can teach courses, live classes, and discussions',
  },
  {
    name: 'admin',
    label: 'ادمین',
    description: 'Platform administrator with full management permissions',
  },
];

async function seed() {
  for (const roleData of DEFAULT_ROLES) {
    const existing = await db.orm.public.Role.where({
      name: roleData.name,
    }).first();

    if (existing) {
      console.log(`Role already exists: ${roleData.name}`);
      continue;
    }

    await db.orm.public.Role.create(roleData);
    console.log(`Created role: ${roleData.name} (${roleData.label})`);
  }

  console.log('Seeding completed successfully.');
  process.exit(0);
}

seed().catch((error) => {
  console.error('Seed failed:', error);
  process.exit(1);
});
