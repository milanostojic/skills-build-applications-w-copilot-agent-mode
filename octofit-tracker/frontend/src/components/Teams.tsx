import { useEffect, useState } from 'react';
import { getJson } from '../api/client.js';
import { CapabilityCard } from './CapabilityCard.js';

type Team = {
  name: string;
  members?: string[];
};

export default function Teams() {
  const [teams, setTeams] = useState<Team[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    getJson<{ teams: Team[] }>('/api/teams')
      .then((data) => {
        if (active) setTeams(data.teams);
      })
      .catch((requestError: unknown) => {
        if (active) setError(requestError instanceof Error ? requestError.message : 'Unknown error');
      });
    return () => { active = false; };
  }, []);

  return (
    <CapabilityCard
      title="Teams"
      description="Manage teams and members."
      loading={teams === null && !error}
      error={error}
      empty={teams !== null && teams.length === 0}
      emptyText="No teams have been created."
    >
      <ul className="list-group">
        {teams?.map((team, index) => (
          <li className="list-group-item" key={`${team.name}-${index}`}>
            <strong>{team.name}</strong>
            {team.members?.length ? ` — ${team.members.join(', ')}` : ''}
          </li>
        ))}
      </ul>
    </CapabilityCard>
  );
}
