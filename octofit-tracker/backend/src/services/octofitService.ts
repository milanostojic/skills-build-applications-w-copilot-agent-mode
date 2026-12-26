import { Activity, Team, User, Workout } from '../models/index.js';

type ApiError = Error & { status: number };

function apiError(status: number, message: string): ApiError {
  return Object.assign(new Error(message), { status });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function readString(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw apiError(400, `${field} is required`);
  }
  return value.trim();
}

function readObjectId(value: unknown, field: string): string {
  const id = readString(value, field);
  if (!/^[0-9a-fA-F]{24}$/.test(id)) {
    throw apiError(400, `${field} must be a well-formed ObjectId`);
  }
  return id;
}

export async function listActivities() {
  return Activity.find().lean();
}

export async function createActivity(input: unknown) {
  if (!isRecord(input)) throw apiError(400, 'Activity input is required');
  const userId = readObjectId(input.userId, 'userId');
  const teamId = readObjectId(input.teamId, 'teamId');
  const type = readString(input.type, 'type');
  if (typeof input.minutes !== 'number' || !Number.isFinite(input.minutes) || input.minutes <= 0) {
    throw apiError(400, 'minutes must be a positive number');
  }

  const [user, team] = await Promise.all([User.findById(userId).lean(), Team.findById(teamId).lean()]);
  if (!user) throw apiError(404, 'User was not found');
  if (!team) throw apiError(404, 'Team was not found');

  return Activity.create({
    user: userId,
    team: teamId,
    type,
    minutes: input.minutes,
    points: input.minutes,
    occurredAt: new Date(),
  });
}

export async function listTeams() {
  return Team.find().lean();
}

export async function createTeam(input: unknown) {
  if (!isRecord(input)) throw apiError(400, 'Team input is required');
  const name = readString(input.name, 'name');
  const mascot = readString(input.mascot, 'mascot');
  if (input.members !== undefined && !Array.isArray(input.members)) {
    throw apiError(400, 'members must be an array');
  }
  const memberIds = (input.members ?? []).map((value) => readObjectId(value, 'member'));
  if (memberIds.length > 0) {
    const existingMembers = await User.find({ _id: { $in: memberIds } }).select('_id').lean();
    if (existingMembers.length !== new Set(memberIds).size) {
      throw apiError(404, 'One or more team members were not found');
    }
  }
  return Team.create({ name, mascot, members: memberIds });
}

export async function getLeaderboard() {
  const [teams, activities] = await Promise.all([Team.find().lean(), Activity.find().lean()]);
  const totals = new Map<string, number>();
  for (const activity of activities) {
    const teamId = activity.team.toString();
    totals.set(teamId, (totals.get(teamId) ?? 0) + activity.points);
  }
  return teams
    .map((team) => ({
      teamName: team.name,
      totalPoints: totals.get(team._id.toString()) ?? 0,
    }))
    .sort((left, right) => right.totalPoints - left.totalPoints || left.teamName.localeCompare(right.teamName))
    .map((entry, index) => ({ ...entry, rank: index + 1 }));
}

export async function suggestWorkouts(userEmail: string) {
  const user = await User.findOne({ email: userEmail }).lean();
  if (!user) throw apiError(404, 'User was not found');

  const recentActivity = await Activity.find({ user: user._id }).sort({ occurredAt: -1 }).limit(1).lean();
  const activityType = recentActivity[0]?.type;
  const focus = activityType === 'run' || activityType === 'cycle'
    ? 'endurance'
    : activityType === 'strength'
      ? 'strength'
      : user.fitnessGoal;
  let workouts = await Workout.find({ focus }).sort({ title: 1 }).lean();
  if (workouts.length === 0) workouts = await Workout.find().sort({ title: 1 }).lean();

  const reason = recentActivity[0]
    ? `Recent ${activityType} activity matches the ${focus} focus.`
    : `Your ${focus} goal matches this workout.`;
  return workouts.map((workout) => ({ ...workout, reason }));
}

export { User };
