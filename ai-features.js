const $ = selector => document.querySelector(selector);
const language = () => window.BirthdayApp?.getState().lang || "ro";
const text = key => window.I18N?.[language()]?.[key] || key;

function setStatus(target, message = "", error = false) {
  target.textContent = message;
  target.hidden = !message;
  target.classList.toggle("error", error);
}

function authRequired() {
  window.BirthdayApp.openAuth();
  const error = new Error("AUTH_REQUIRED");
  error.status = 401;
  return error;
}

async function getToken(refresh = false) {
  try { return await window.AppAuth?.getToken?.(refresh); }
  catch (error) {
    if (["auth/user-token-expired", "auth/invalid-user-token", "auth/user-disabled"].includes(error?.code)) return null;
    throw new Error("NETWORK_ERROR");
  }
}

async function aiRequest(path, payload, { signal } = {}) {
  let token = await getToken();
  signal?.throwIfAborted();
  if (!token) throw authRequired();
  const send = currentToken => fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${currentToken}` },
    body: JSON.stringify(payload),
    signal
  });
  let response;
  try {
    response = await send(token);
    if (response.status === 401) {
      token = await getToken(true);
      signal?.throwIfAborted();
      if (token) response = await send(token);
    }
  } catch {
    signal?.throwIfAborted();
    throw new Error("NETWORK_ERROR");
  }
  if (response.status === 401) throw authRequired();
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(result.error || "AI_ERROR");
    error.status = response.status;
    throw error;
  }
  return result;
}

function aiErrorText(error) {
  if (error?.message === "AUTH_REQUIRED" || error?.status === 401) return text("aiLogin");
  if (error?.message === "NETWORK_ERROR") return text("aiNetworkError");
  if (error?.status >= 500 || error?.status === 429) return text("aiServiceError");
  return text("aiError");
}

window.BirthdayAI = { request: aiRequest, errorText: aiErrorText, setStatus };

const photoDialog = $("#birthdayDialog");
const photoStatus = $("#photoAIStatus");
let photoRun;
photoDialog.addEventListener("close", () => {
  if (photoDialog.open) return;
  photoRun?.abort();
  setStatus(photoStatus);
});

$("#generatePhotoAI").addEventListener("click", async () => {
  const button = $("#generatePhotoAI");
  if (button.disabled) return;
  const interests = $("#personInterests").value.trim();
  const notes = $("#personNote").value.trim();
  const themes = {
    birthday: "a birthday celebration",
    anniversary: "a couple's anniversary, a timeless romantic celebration",
    nameDay: "a festive name day",
    important: "a meaningful personal milestone"
  };
  const theme = themes[$("#personEventType").value] || themes.important;
  const request = new AbortController();
  photoRun = request;
  button.disabled = true;
  button.classList.add("loading");
  setStatus(photoStatus, text("aiThinking"));
  try {
    const { dataURI } = await aiRequest("/api/generate-image", {
      interests,
      description: notes || theme,
      lang: language()
    }, { signal: request.signal });
    if (typeof dataURI !== "string" || !/^data:image\/(?:jpeg|png|webp);base64,/.test(dataURI)) {
      throw new Error("EMPTY_AI_RESPONSE");
    }
    const image = await (await fetch(dataURI, { signal: request.signal })).blob();
    const preview = await window.BirthdayApp.preparePhoto(image);
    if (!request.signal.aborted && photoDialog.open) {
      window.BirthdayApp.setPendingPhoto(preview);
      setStatus(photoStatus, text("aiPhotoReady"));
    }
  } catch (error) {
    if (!request.signal.aborted && photoDialog.open) setStatus(photoStatus, aiErrorText(error), true);
  } finally {
    if (photoRun === request) {
      photoRun = null;
      button.disabled = false;
      button.classList.remove("loading");
    }
  }
});

$("#giftList").addEventListener("click", async event => {
  const button = event.target.closest("[data-ai-gift]");
  if (!button) return;
  const person = window.BirthdayApp.getItem(button.dataset.aiGift);
  if (!person) return;
  $("#aiGiftFor").textContent = person.name;
  $("#aiGiftResult").textContent = text("aiThinking");
  $("#giftAiDialog").showModal();
  button.disabled = true;
  try {
    const { name, relation, date, interests, gift, budget } = person;
    const result = await aiRequest("/api/gift-advice", { name, relation, date, interests, gift, budget, lang: language(), currency: window.BirthdayApp.getState().profile?.currency || "MDL" });
    $("#aiGiftResult").textContent = result.advice;
  } catch (error) {
    $("#aiGiftResult").textContent = aiErrorText(error);
  } finally {
    button.disabled = false;
  }
});

$("#copyGiftAdvice").addEventListener("click", async () => {
  await navigator.clipboard.writeText($("#aiGiftResult").textContent);
  window.BirthdayApp.notify(text("copied"));
});
