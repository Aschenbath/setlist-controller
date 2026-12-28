import type { PreServiceCheck } from '../../src/shared/snapshot.ts';

// A connection target's pre-service check against the set, as the producer's row and the setup
// screen both show it (PreServiceCheck in snapshot.ts). A file check's problems come before the names
// it cannot match, so that none of them reads as under "Cannot match:".
export function CheckResult({ check }: { check: PreServiceCheck }) {
  return (
    <div className={`check ${check.kind}`}>
      {check.kind === 'not-checked' && <p className="check-status">Not checked.</p>}
      {check.kind === 'matched' && (
        <>
          <p className="check-status">{check.passText}</p>
          <CheckNotes notes={check.notes} />
        </>
      )}
      {check.kind === 'unmatched' && (
        <>
          {check.problems.length > 0 && <p className="check-status">Problems:</p>}
          <Problems problems={check.problems} />
          {check.names.length > 0 && (
            <>
              <p className="check-status">Cannot match:</p>
              <ul className="check-unmatched">
                {check.names.map((name, index) => (
                  <li key={index} className="check-unmatched-name">
                    {name}
                  </li>
                ))}
              </ul>
            </>
          )}
          <CheckNotes notes={check.notes} />
        </>
      )}
      {check.kind === 'device' && (
        <>
          {check.notes.map((note, index) => (
            <p key={index} className="check-status check-note">
              {note}
            </p>
          ))}
          <Problems problems={check.problems} />
        </>
      )}
    </div>
  );
}

// A file check's notes under "Notes:", and nothing when it has none. The heading is not a
// check-status line, which takes the check's green or warning colour.
function CheckNotes({ notes }: { notes: string[] }) {
  if (notes.length === 0) return null;
  return (
    <>
      <p className="check-notes-heading">Notes:</p>
      <ul className="check-notes">
        {notes.map((note, index) => (
          <li key={index} className="check-note">
            {note}
          </li>
        ))}
      </ul>
    </>
  );
}

// A check's problem lines, in the warning colour, or nothing when there are none. A file check puts
// them under "Problems:"; a device check shows them with no heading.
function Problems({ problems }: { problems: string[] }) {
  if (problems.length === 0) return null;
  return (
    <ul className="check-problems">
      {problems.map((problem, index) => (
        <li key={index} className="check-problem">
          {problem}
        </li>
      ))}
    </ul>
  );
}
