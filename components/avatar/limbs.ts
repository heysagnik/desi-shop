// Shared by the page and by scripts/avatar, which Node runs directly, so only plain type annotations here.
import * as THREE from "three";

/** Joints along the forearm, each taking a larger share of the hand's roll. */
export const ROLLS = 4;
/** How far the point of the elbow moves out at a right angle, in metres. */
const ELBOW_POINT = 0.0035;
/** The arm's thickness on the inside of the elbow, which decides how far the flesh there is pushed out by a fold. */
const FOLD = 0.03;
const MAX_FOLD = 0.024;

type Side = "Left" | "Right";

/** Helper joints as [name, parent, the bone whose rest position and rotation they copy]. */
export const helpersOf = (side: Side) => [
  [`${side}Elbow`, `${side}Arm`, `${side}ForeArm`],
  [`${side}Crease`, `${side}Arm`, `${side}ForeArm`],
  ...Array.from({ length: ROLLS }, (_, k) => [`${side}Roll${k}`, `${side}Arm`, `${side}ForeArm`]),
  [`${side}Wrist`, `${side}Roll0`, `${side}Hand`],
];

/**
 * Follows the forearm and hand with helper joints that carry the skin: half the bend at the elbow and at the wrist,
 * and the hand's roll spread along the forearm. Without them the skin pinches at the joints and wrings like a towel.
 * Create it in the rest pose, then call the result after every change to the arm.
 */
export function createLimb(bone: (name: string) => THREE.Object3D, side: Side) {
  const [fore, hand, elbow, crease, wrist] = ["ForeArm", "Hand", "Elbow", "Crease", "Wrist"].map((part) => bone(side + part));
  const rolls = Array.from({ length: ROLLS }, (_, k) => bone(`${side}Roll${k}`));
  const [restFore, restHand] = [fore.quaternion.clone(), hand.quaternion.clone()];
  const unrestHand = restHand.clone().invert();
  const pivot = elbow.position.clone();
  const X = new THREE.Vector3(1, 0, 0);
  const upperAxis = pivot.clone().normalize();
  const restAxis = X.clone().applyQuaternion(restFore);
  /** One over the cosine of half the elbow's bend: where the two inner surfaces meet. */
  const meeting = () => 1 / Math.max(0.35, Math.sqrt(1 - upperAxis.distanceToSquared(axis) / 4));
  const [axis, outward] = [new THREE.Vector3(), new THREE.Vector3()];
  const [swing, straight, inverse, bend, roll, still] = Array.from({ length: 6 }, () => new THREE.Quaternion());

  axis.copy(restAxis);
  const [restMeeting, restPoint] = [meeting(), upperAxis.distanceTo(axis)];

  return () => {
    axis.copy(X).applyQuaternion(fore.quaternion);
    swing.setFromUnitVectors(restAxis, axis);
    straight.copy(swing).multiply(restFore);
    // How the hand sits on a forearm that has not rolled at all: first its roll, then its bend.
    bend.copy(inverse.copy(straight).invert()).multiply(fore.quaternion).multiply(hand.quaternion).multiply(unrestHand);
    const angle = 2 * Math.atan2(bend.x, bend.w);
    const turn = Math.atan2(Math.sin(angle), Math.cos(angle));
    bend.multiply(roll.setFromAxisAngle(X, -turn));

    elbow.quaternion.slerpQuaternions(still, swing, 0.5).multiply(restFore);
    crease.quaternion.copy(elbow.quaternion);
    outward.copy(upperAxis).sub(axis).normalize();
    elbow.position.copy(pivot).addScaledVector(outward, ELBOW_POINT * (upperAxis.distanceTo(axis) - restPoint));
    crease.position.copy(pivot).addScaledVector(outward, -Math.min(MAX_FOLD, FOLD * (meeting() - restMeeting)));
    rolls.forEach((joint, k) => joint.quaternion.copy(straight).multiply(roll.setFromAxisAngle(X, (turn * k) / (ROLLS - 1))));
    wrist.quaternion.slerpQuaternions(still, bend, 0.5).multiply(roll.setFromAxisAngle(X, turn)).multiply(restHand);
    return turn;
  };
}
