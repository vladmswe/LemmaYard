import type { Metadata } from "next";
import Link from "next/link";

import { EmptyState } from "@/components/empty-state";
import { Reveal } from "@/components/motion/reveal";
import { PageHead } from "@/components/page-head";
import { CreateRoomDialog } from "@/components/rooms/create-room-dialog";
import { RoomCard } from "@/components/rooms/room-card";
import { RoomSteps } from "@/components/rooms/room-steps";
import { buttonVariants } from "@/components/ui/button";
import { getCurrentUser } from "@/server/auth/session";
import { getDb } from "@/server/db";
import { listMyRoomsV2 } from "@/server/rooms/room-list";

export const metadata: Metadata = {
  title: "Rooms · LemmaYard",
  description:
    "Practise with friends: a private room, an invite link and timed sessions with the same random problems for everyone.",
};
export const dynamic = "force-dynamic";

const SUBTITLE =
  "A room is your team: its own members, invite link, weekly sessions and history. Other teams never see it.";

/**
 * Rooms list (rooms-v2 §2.5). Signed out: what rooms are, in three steps,
 * with Sign up / Log in (rooms-v2 §21: the page is reachable from the header
 * for everyone). Signed in without rooms: the empty state plus the steps.
 */
export default async function RoomsPage() {
  const user = await getCurrentUser();
  if (!user) return <RoomsIntro />;
  const now = new Date();
  const rooms = await listMyRoomsV2(getDb(), user.id, now);

  return (
    <>
      <PageHead
        size="d1"
        qed
        crumbs={[{ label: "Home", href: "/" }, { label: "Rooms" }]}
        title="Rooms"
        subtitle={SUBTITLE}
        actions={rooms.length > 0 ? <CreateRoomDialog /> : undefined}
      />
      <div className="container-page py-10 min-[961px]:py-14">
        {rooms.length === 0 ? (
          <div className="flex flex-col gap-8">
            <EmptyState title="No rooms yet" given="friends" want="a weekly session" action={<CreateRoomDialog />}>
              Create a team room, send the invite link to your friends, then start a timed session together. Got an
              invite? Open the link you received.
            </EmptyState>
            <section aria-labelledby="rooms-how" className="mx-auto flex w-full max-w-4xl flex-col gap-4">
              <h2 id="rooms-how" className="text-lg/7 font-semibold">
                How it works
              </h2>
              <RoomSteps tone="card" />
            </section>
          </div>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2 sm:gap-6 lg:grid-cols-3">
            {rooms.map((room, i) => (
              <Reveal as="li" index={i} key={room.id}>
                <RoomCard room={room} now={now} />
              </Reveal>
            ))}
          </ul>
        )}
        {rooms.length > 0 && (
          <p className="mt-6 text-sm text-muted-foreground">
            Each team creates its own room. Rooms with a weekly schedule show the next session here; nothing starts
            automatically.
          </p>
        )}
      </div>
    </>
  );
}

/** Signed out: nothing personal is read; the steps and a way in. */
function RoomsIntro() {
  return (
    <>
      <PageHead
        size="d1"
        qed
        crumbs={[{ label: "Home", href: "/" }, { label: "Rooms" }]}
        title="Rooms"
        subtitle={SUBTITLE}
        actions={
          <div className="flex flex-wrap gap-3">
            <Link href="/register?next=%2Frooms" className={buttonVariants()} data-testid="rooms-sign-up">
              Sign up to create a room
            </Link>
            <Link href="/login?next=%2Frooms" className={buttonVariants({ variant: "secondary" })}>
              Log in
            </Link>
          </div>
        }
      />
      <div className="container-page flex flex-col gap-4 py-10 min-[961px]:py-14">
        <h2 className="text-lg/7 font-semibold">How it works</h2>
        <RoomSteps tone="card" />
        <p className="text-sm text-muted-foreground">
          Got an invite link? Open it, sign up or log in, and you join the room.
        </p>
      </div>
    </>
  );
}
