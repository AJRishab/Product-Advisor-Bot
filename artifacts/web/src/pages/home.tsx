import { useState, useRef, useEffect } from "react";
import { useRecommendProducts } from "@workspace/api-client-react";
import type { ChatTurn, ProductMatch } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Send, RefreshCw, Plus, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";

type UIMessage = {
  id: string;
  role: "user" | "assistant";
  content: string;
  matches?: ProductMatch[];
  isError?: boolean;
};

const INITIAL_MESSAGE: UIMessage = {
  id: "welcome",
  role: "assistant",
  content: "Hello! I'm your Product Advisor. I can help you find the right item for your specific needs. What kind of care are you looking for today?",
};

const CATEGORY_QUICK_REPLIES = [
  "Laundry",
  "Hair Care",
  "Skin Care",
  "Baby Care",
  "Oral Care",
  "Grooming",
];

function ProductCard({ match }: { match: ProductMatch }) {
  const { product, whyThisFits } = match;

  return (
    <div className="mt-3 flex flex-col gap-2 rounded-2xl border border-primary/10 bg-white p-4 shadow-sm transition-all hover:shadow-md dark:border-primary/20 dark:bg-card dark:hover:shadow-md-dark">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            {product.brand}
          </p>
          <h4 className="font-medium text-foreground">{product.productName}</h4>
        </div>
        <Badge variant={product.priceTier === "Premium" ? "default" : product.priceTier === "Mid-range" ? "secondary" : "outline"} className="shrink-0">
          {product.priceTier}
        </Badge>
      </div>
      <p className="text-sm leading-relaxed text-muted-foreground">
        {whyThisFits}
      </p>
    </div>
  );
}

function TypingIndicator() {
  return (
    <div className="flex w-fit items-center gap-1 rounded-2xl rounded-bl-none bg-muted px-4 py-3">
      <div className="typing-dot h-1.5 w-1.5 rounded-full bg-primary" />
      <div className="typing-dot h-1.5 w-1.5 rounded-full bg-primary" />
      <div className="typing-dot h-1.5 w-1.5 rounded-full bg-primary" />
    </div>
  );
}

export default function Home() {
  const [messages, setMessages] = useState<UIMessage[]>([INITIAL_MESSAGE]);
  const [inputText, setInputText] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);
  
  const recommendMutation = useRecommendProducts();

  const scrollToBottom = () => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, recommendMutation.isPending]);

  const handleSendMessage = (text: string) => {
    if (!text.trim()) return;

    const userMsg: UIMessage = {
      id: Date.now().toString(),
      role: "user",
      content: text.trim(),
    };

    const newMessages = [...messages, userMsg];
    setMessages(newMessages);
    setInputText("");

    // Prepare history for API (excluding the local welcome and errors)
    const history: ChatTurn[] = newMessages
      .filter((m) => !m.isError && m.id !== "welcome")
      .map((m) => ({
        role: m.role,
        content: m.content,
      }));

    // Remove the current message we are about to send from history
    // actually the API expects history to not include the current message if it's sent separately
    const apiHistory = history.slice(0, -1);

    recommendMutation.mutate(
      {
        data: {
          message: text.trim(),
          history: apiHistory,
        },
      },
      {
        onSuccess: (data) => {
          setMessages((prev) => [
            ...prev,
            {
              id: Date.now().toString(),
              role: "assistant",
              content: data.reply,
              matches: data.matches,
            },
          ]);
        },
        onError: () => {
          setMessages((prev) => [
            ...prev,
            {
              id: Date.now().toString(),
              role: "assistant",
              content: "Sorry, I'm having trouble reaching my product notes right now -- try again in a moment.",
              isError: true,
            },
          ]);
        },
      }
    );
  };

  const handleStartOver = () => {
    setMessages([INITIAL_MESSAGE]);
    recommendMutation.reset();
  };

  const lastMessage = messages[messages.length - 1];
  const showCategoryReplies = messages.length === 1 && lastMessage.role === "assistant";
  const showActionReplies = lastMessage?.role === "assistant" && lastMessage.matches && lastMessage.matches.length > 0;

  return (
    <div className="mx-auto flex h-[100dvh] max-w-2xl flex-col bg-background md:py-8">
      {/* Header */}
      <header className="flex items-center justify-between border-b bg-background/80 px-6 py-4 backdrop-blur-md md:rounded-t-3xl md:border-x md:border-t">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/10 text-primary">
            <Sparkles className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-semibold tracking-tight">Product Advisor</h1>
            <p className="text-xs font-medium text-muted-foreground">Always ready to help</p>
          </div>
        </div>
        {messages.length > 1 && (
          <Button variant="ghost" size="icon" onClick={handleStartOver} className="text-muted-foreground hover:text-foreground rounded-full">
            <RefreshCw className="h-4 w-4" />
          </Button>
        )}
      </header>

      {/* Chat Area */}
      <div 
        ref={scrollRef}
        className="chat-scroll flex flex-1 flex-col overflow-y-auto bg-slate-50/50 p-6 dark:bg-slate-900/50 md:border-x"
      >
        <div className="flex flex-col gap-6 pb-4">
          {messages.map((msg, idx) => {
            const isUser = msg.role === "user";
            return (
              <div
                key={msg.id}
                className={cn(
                  "flex w-full animate-in fade-in slide-in-from-bottom-2 duration-300 ease-out",
                  isUser ? "justify-end" : "justify-start"
                )}
              >
                <div
                  className={cn(
                    "flex max-w-[85%] flex-col",
                    isUser ? "items-end" : "items-start"
                  )}
                >
                  <div
                    className={cn(
                      "rounded-2xl px-5 py-3.5 text-[15px] leading-relaxed shadow-sm",
                      isUser
                        ? "rounded-br-none bg-primary text-primary-foreground"
                        : msg.isError
                        ? "rounded-bl-none bg-destructive/10 text-destructive-foreground"
                        : "rounded-bl-none bg-white text-foreground border border-primary/5 dark:bg-card dark:border-primary/10"
                    )}
                  >
                    {msg.content}
                  </div>
                  
                  {msg.matches && msg.matches.length > 0 && (
                    <div className="mt-2 flex w-full flex-col gap-1">
                      {msg.matches.map((match, i) => (
                        <div key={i} className="animate-in fade-in slide-in-from-bottom-2 duration-500 fill-mode-both" style={{ animationDelay: `${(i + 1) * 150}ms` }}>
                          <ProductCard match={match} />
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            );
          })}

          {recommendMutation.isPending && (
            <div className="flex w-full animate-in fade-in slide-in-from-bottom-2 justify-start">
              <TypingIndicator />
            </div>
          )}

          {/* Inline Quick Replies for empty state */}
          {showCategoryReplies && !recommendMutation.isPending && (
            <div className="mt-2 flex flex-wrap gap-2 animate-in fade-in slide-in-from-bottom-2 duration-500 fill-mode-both" style={{ animationDelay: "300ms" }}>
              {CATEGORY_QUICK_REPLIES.map((cat) => (
                <Button
                  key={cat}
                  variant="outline"
                  className="rounded-full bg-white transition-all hover:-translate-y-0.5 hover:shadow-md active:translate-y-0"
                  onClick={() => handleSendMessage(cat)}
                >
                  {cat}
                </Button>
              ))}
            </div>
          )}

          {/* Action Replies after suggestions */}
          {showActionReplies && !recommendMutation.isPending && (
            <div className="mt-4 flex flex-wrap gap-3 animate-in fade-in slide-in-from-bottom-2 duration-500 fill-mode-both" style={{ animationDelay: "300ms" }}>
              <Button
                variant="outline"
                className="rounded-full bg-white shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md active:translate-y-0"
                onClick={() => handleSendMessage("Can you show me another option?")}
              >
                <Plus className="mr-2 h-4 w-4" />
                Compare another option
              </Button>
              <Button
                variant="ghost"
                className="rounded-full hover:bg-muted"
                onClick={handleStartOver}
              >
                Start over
              </Button>
            </div>
          )}
        </div>
      </div>

      {/* Input Area */}
      <div className="bg-background p-4 pt-2 md:rounded-b-3xl md:border-x md:border-b md:pb-6 md:px-6">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSendMessage(inputText);
          }}
          className="relative flex items-center"
        >
          <Input
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            placeholder="Type your message..."
            className="pr-12 text-base shadow-sm"
            disabled={recommendMutation.isPending}
          />
          <Button
            type="submit"
            size="icon"
            className="absolute right-1.5 h-9 w-9 rounded-full"
            disabled={!inputText.trim() || recommendMutation.isPending}
          >
            <Send className="h-4 w-4" />
            <span className="sr-only">Send message</span>
          </Button>
        </form>
        <div className="mt-3 text-center text-xs text-muted-foreground opacity-70">
          This is an independent product advisor. No medical claims are made.
        </div>
      </div>
    </div>
  );
}
