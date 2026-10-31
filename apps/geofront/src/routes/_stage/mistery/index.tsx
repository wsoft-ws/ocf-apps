import { createFileRoute } from "@tanstack/react-router";

import { ChatScreen } from "../../../components/mistery/chat-screen";

export const Route = createFileRoute("/_stage/mistery/")({
  component: ChatScreen,
});
