Of course. Based on the research, here is a singular migration guide to help you transition your application from the direct OpenAI API to Azure, focusing on replicating your agentic workflows with GPT-5 and integrated search capabilities.

### **Migration Guide: From OpenAI to Azure AI Foundry**

This guide provides a comprehensive plan for migrating your agentic application, which currently uses the OpenAI API for GPT-5 and its integrated search features, to Microsoft Azure. The primary Azure services you will use are the **Azure AI Foundry** for model access and the **Azure AI Foundry Agent Service** for building and orchestrating your agents.

---

### 1. Core Concept Mapping: OpenAI to Azure

First, let's map your current components to their equivalents in the Azure ecosystem. Understanding this one-to-one relationship is the key to a successful migration.

| **OpenAI Component**   | **Azure Equivalent**                     | **Notes**                                                                                                                             |
| ---------------------------- | ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| OpenAI API Endpoint          | **Azure AI Foundry Endpoint**            | The base URL and authentication method will change. Azure uses Azure Active Directory (AAD) for robust security.                            |
| `gpt-5`Model               | **`gpt-5`Model in Azure AI Foundry**   | Accessed via the**Model Router**or by deploying a dedicated instance. Azure provides different tiers (e.g.,`gpt-5`,`gpt-5-mini`). |
| Integrated Search Feature    | **Grounding with Bing Search Tool**      | This is a pre-built tool within the Azure AI Foundry Agent Service that you explicitly add to your agents.                                  |
| Agentic SDK / Assistants API | **Azure AI Foundry Agent Service & SDK** | This is Azure's dedicated framework for defining, managing, and orchestrating agents and their tools.                                       |

---

### 2. Authentication and Endpoint Configuration

Your first code-level change will be updating how your application authenticates and where it sends requests.

* **From OpenAI API Keys:** You will move away from bearer tokens (`sk-...`).
* **To Azure Active Directory (AAD):** The standard and most secure method for Azure services. Your application will be granted a security principal (like a Managed Identity or Service Principal) which is then assigned permissions to the AI Foundry resource. This eliminates the need to manage secret keys in your code.

This is our API endpoint and it will need to change from `api.openai.com` to a format specific to our Azure resource:

```
https://aph-cognitive-sandbox-openai-eastus2.openai.azure.com/
```

The REST API call structure will also be different. For example, a call to the GPT-5 model deployed in Azure looks like this:

Endpoint:

POST {endpoint}/openai/deployments/{deployment-id}/chat/completions?api-version=2024-05-01-preview

**Request Body:**

**JSON**

```
{
  "messages": [
    {
      "role": "user",
      "content": "Tell me about the Azure AI Foundry."
    }
  ],
  "max_tokens": 800,
  "temperature": 0.7
}
```

---

### 3. Accessing GPT-5 in Azure

In Azure, you don't just call a model name directly. You access it through the  **Azure AI Foundry** , which provides more control and choice.

1. **Register for Access:** First, you must register your Azure subscription for access to the GPT-5 family of models through the Azure AI Foundry.
2. **Use the Model Router (Recommended):** The Foundry includes a  **Model Router** , a smart endpoint that automatically directs your request to the best available model (`gpt-5`, `gpt-5-mini`, etc.) based on token count, cost, and performance considerations. This is ideal for dynamic workloads.
3. **Deploy a Dedicated Instance:** For predictable performance, you can deploy a specific model (e.g., `gpt-5`) as a dedicated endpoint within your AI Foundry resource. Your application then calls this specific deployment.

---

### 4. Replicating Agentic Workflows

This is the most critical part of the migration. You will replace your current agentic SDK logic with the  **Azure AI Foundry Agent Service** . This service is designed to replicate and enhance the functionality of frameworks like the OpenAI Assistants API.

#### **Step 1: Define the Agent**

You create an agent using the Agent Service API. This definition includes its core instructions, the model it should use (e.g., a GPT-5 deployment), and the tools it has access to.

**JSON**

```
// Example: Creating an agent via REST API
POST /agents?api-version=2024-05-01-preview

{
  "name": "MultistageResearchAgent",
  "instructions": "You are a research assistant. First, use Bing Search to find information. Second, critically evaluate the information. Third, format the output as a summary.",
  "modelSettings": {
    "modelId": "azure_gpt-5" 
  }
}
```

#### **Step 2: Add the Bing Search Tool**

To replicate the integrated search capability, you explicitly add the **Grounding with Bing Search** tool to your agent. This is done via a simple API call to the agent's configuration.

* **How it Works:** When your agent's logic determines it needs to search the web, it invokes this tool. The Agent Service handles the call to the Bing Search API, retrieves the results, and injects them back into the context for the model to use. This provides timely, real-world information to ground the model's responses.
* **Benefits:** This approach offers greater transparency and control compared to a black-box integrated search. You can configure aspects of the search and it is logged as a distinct step in the agent's execution trace.

#### **Step 3: Orchestrate the Conversation**

You will manage the multi-step logic of your agent by creating a **conversation thread** using the Agent Service API.

1. **Create a Thread:** This represents a single, stateful interaction with the agent.
2. **Add a User Message:** You add the user's initial prompt to the thread.
3. **Run the Agent:** You trigger a `run` on the thread. The Agent Service takes over, interpreting the prompt, deciding which tools to use (e.g., Bing Search), executing them, and generating a response.
4. **Manage Conditional Logic:** For complex conditional flows ("if the search result is ambiguous, perform a follow-up search"), you can use  **Azure Prompt Flow** . Prompt Flow allows you to design the agent's execution graph visually, defining specific conditional paths, data transformations, and decision points between model calls. This is where you will rebuild the core logic from your existing agentic SDK.

---

### 5. Proposed Migration Plan

We recommend a phased approach to de-risk the migration.

* **Phase 1: Foundation (1-2 weeks)**
  * Set up your Azure subscription and create an Azure AI Foundry resource.
  * Register for GPT-5 access.
  * Configure Azure AD authentication for your application.
  * Deploy a test `gpt-5` model and successfully make basic chat completion calls, replacing your direct OpenAI API calls.
* **Phase 2: Agent & Tooling (2-3 weeks)**
  * Create a simple agent using the Agent Service.
  * Add the "Grounding with Bing Search" tool to the agent.
  * Replicate a simple search-and-summarize task that currently exists in your application.
* **Phase 3: Logic & Orchestration (3-4 weeks)**
  * Begin rebuilding your complex, multi-stage agent logic using Azure Prompt Flow integrated with the Agent Service.
  * Focus on replicating the conditional information evaluation and output formatting steps.
  * This phase will require the most development effort as you translate your SDK logic into Prompt Flow's graphical interface and Python nodes.
* **Phase 4: Optimization & Go-Live (2 weeks)**
  * Conduct thorough testing, comparing the performance, latency, and accuracy of the new Azure-based agent against your existing OpenAI implementation.
  * Monitor costs using Azure Cost Management and optimize your model choices (e.g., using the Model Router).
  * Plan for the final cutover.

By following this guide, you can systematically migrate your application to Azure, taking full advantage of its enterprise-grade security, scalability, and advanced agentic tooling while maintaining the powerful generative capabilities of GPT-5.
